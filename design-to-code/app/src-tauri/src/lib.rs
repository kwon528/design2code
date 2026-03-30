use reqwest;
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

/// 템플릿 디렉토리 경로 (하드코딩 — 추후 개선)
const TEMPLATES_DIR: &str = "/Users/byounggulkwon/project/hackathon/design-to-code/templates";

/// 플레이스홀더 치환 대상 확장자
fn should_replace_placeholders(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some("md" | "yml" | "yaml" | "sh" | "example") => true,
        _ => false,
    }
}

/// 디렉토리를 재귀 복사하면서 플레이스홀더 치환
fn copy_dir_recursive(
    src: &Path,
    dst: &Path,
    replacements: &[(String, String)],
) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("디렉토리 생성 실패 {}: {}", dst.display(), e))?;

    let entries = fs::read_dir(src)
        .map_err(|e| format!("디렉토리 읽기 실패 {}: {}", src.display(), e))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("엔트리 읽기 실패: {}", e))?;
        let src_path = entry.path();
        let file_name = entry.file_name();
        let dst_path = dst.join(&file_name);

        if src_path.is_dir() {
            copy_dir_recursive(&src_path, &dst_path, replacements)?;
        } else {
            if should_replace_placeholders(&src_path) {
                // 텍스트 파일: 읽고 치환 후 쓰기
                let content = fs::read_to_string(&src_path)
                    .map_err(|e| format!("파일 읽기 실패 {}: {}", src_path.display(), e))?;
                let mut replaced = content;
                for (placeholder, value) in replacements {
                    replaced = replaced.replace(placeholder.as_str(), value.as_str());
                }
                fs::write(&dst_path, replaced)
                    .map_err(|e| format!("파일 쓰기 실패 {}: {}", dst_path.display(), e))?;
            } else {
                // 바이너리 파일: 그대로 복사
                fs::copy(&src_path, &dst_path)
                    .map_err(|e| format!("파일 복사 실패 {}: {}", src_path.display(), e))?;
            }
        }
    }
    Ok(())
}

#[tauri::command]
async fn create_project_files(
    path: String,
    slug: String,
    name: String,
    project_type: String,
    description: String,
    github_owner: String,
) -> Result<String, String> {
    let templates_dir = PathBuf::from(TEMPLATES_DIR);
    if !templates_dir.exists() {
        return Err(format!("템플릿 디렉토리를 찾을 수 없습니다: {}", TEMPLATES_DIR));
    }

    let project_root = PathBuf::from(&path).join(&slug);

    // 이미 존재하면 에러
    if project_root.exists() {
        return Err(format!("프로젝트 디렉토리가 이미 존재합니다: {}", project_root.display()));
    }

    fs::create_dir_all(&project_root)
        .map_err(|e| format!("프로젝트 루트 생성 실패: {}", e))?;

    // 플레이스홀더 치환 매핑
    let replacements: Vec<(String, String)> = vec![
        ("{{PROJECT_NAME}}".to_string(), name.clone()),
        ("{{PROJECT_SLUG}}".to_string(), slug.clone()),
        ("{{PROJECT_TYPE}}".to_string(), project_type.clone()),
        ("{{PROJECT_DESCRIPTION}}".to_string(), description.clone()),
    ];

    // 템플릿 복사: scenario-repo → {slug}-scenarios, dev-repo → {slug}-dev, demo-repo → {slug}-demo
    let template_mappings = [
        ("scenario-repo", format!("{}-scenarios", slug)),
        ("dev-repo", format!("{}-dev", slug)),
        ("demo-repo", format!("{}-demo", slug)),
    ];
    for (tpl, dest_name) in &template_mappings {
        let src = templates_dir.join(tpl);
        if src.exists() {
            let dst = project_root.join(dest_name);
            copy_dir_recursive(&src, &dst, &replacements)?;
        }
    }

    // .env 파일 생성
    let env_content = format!(
        r#"# {name} 프로젝트 환경변수
# 자동 생성됨 — 필요한 값을 채워주세요.

# === Figma ===
export FIGMA_FILE_KEY=""
export FIGMA_TOKEN=""

# === GitHub ===
export GITHUB_OWNER="{github_owner}"
export DEV_REPO_NAME="{slug}-dev"
export DEMO_REPO_NAME="{slug}-demo"
export GH_PAT=""

# === Slack ===
export SLACK_CHANNEL_ID=""
export SLACK_WEBHOOK_URL=""
"#,
        name = name,
        github_owner = github_owner,
        slug = slug,
    );
    let scenarios_dir = project_root.join(format!("{}-scenarios", slug));
    fs::write(scenarios_dir.join(".env"), &env_content)
        .map_err(|e| format!(".env 생성 실패: {}", e))?;

    // .gitignore 생성
    let gitignore_content = r#"# Environment
.env
.env.local

# OS
.DS_Store
Thumbs.db

# IDE
.idea/
.vscode/
*.swp
*.swo

# Node
node_modules/
dist/
build/

# Logs
*.log
"#;
    fs::write(scenarios_dir.join(".gitignore"), gitignore_content)
        .map_err(|e| format!(".gitignore 생성 실패: {}", e))?;

    Ok(project_root.display().to_string())
}

#[tauri::command]
async fn figma_get_me(token: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let response = client
        .get("https://api.figma.com/v1/me")
        .header("X-Figma-Token", &token)
        .send()
        .await
        .map_err(|e| format!("요청 실패: {}", e))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("응답 읽기 실패: {}", e))?;

    if !status.is_success() {
        // 403일 때 scope 에러인지 확인
        if let Ok(json) = serde_json::from_str::<Value>(&body) {
            if let Some(err) = json.get("err").and_then(|e| e.as_str()) {
                if err.contains("scope") {
                    return Err(format!("권한이 부족합니다. 토큰에 다음 권한을 추가하세요:\n- User data: Read\n- File content: Read\n- File comments: Read/Write\n- File versions: Read\n\n상세: {}", err));
                }
            }
        }
        return Err(format!("유효하지 않은 Figma 토큰입니다. (HTTP {})", status));
    }

    Ok(body)
}

/// 토큰의 권한을 검증 — 각 필요한 API 엔드포인트를 호출해서 확인
#[tauri::command]
async fn figma_check_scopes(token: String, file_key: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let mut missing: Vec<&str> = Vec::new();

    // 1. current_user:read — /v1/me
    let r = client.get("https://api.figma.com/v1/me")
        .header("X-Figma-Token", &token)
        .send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        missing.push("User data: Read");
    }

    // 2. file_content:read — /v1/files/:key (metadata only)
    if !file_key.is_empty() {
        let url = format!("https://api.figma.com/v1/files/{}?depth=1", file_key);
        let r = client.get(&url)
            .header("X-Figma-Token", &token)
            .send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() {
            missing.push("File content: Read");
        }
    }

    // 3. file_comments:read — /v1/files/:key/comments
    if !file_key.is_empty() {
        let url = format!("https://api.figma.com/v1/files/{}/comments", file_key);
        let r = client.get(&url)
            .header("X-Figma-Token", &token)
            .send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() {
            missing.push("File comments: Read/Write");
        }
    }

    // 4. file_versions:read — /v1/files/:key/versions
    if !file_key.is_empty() {
        let url = format!("https://api.figma.com/v1/files/{}/versions", file_key);
        let r = client.get(&url)
            .header("X-Figma-Token", &token)
            .send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() {
            missing.push("File versions: Read");
        }
    }

    if missing.is_empty() {
        Ok("{\"ok\":true}".to_string())
    } else {
        Err(format!("다음 권한이 부족합니다:\n{}", missing.join("\n")))
    }
}

#[tauri::command]
async fn figma_get_comments(token: String, file_key: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let url = format!("https://api.figma.com/v1/files/{}/comments", file_key);
    let response = client
        .get(&url)
        .header("X-Figma-Token", &token)
        .send()
        .await
        .map_err(|e| format!("요청 실패: {}", e))?;

    if !response.status().is_success() {
        return Err(format!(
            "Figma 댓글 조회 실패 (HTTP {})",
            response.status()
        ));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("응답 읽기 실패: {}", e))?;
    Ok(body)
}

/// Figma 파일 버전 히스토리 조회
#[tauri::command]
async fn figma_get_versions(token: String, file_key: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let url = format!("https://api.figma.com/v1/files/{}/versions", file_key);
    let response = client
        .get(&url)
        .header("X-Figma-Token", &token)
        .send()
        .await
        .map_err(|e| format!("요청 실패: {}", e))?;

    if !response.status().is_success() {
        return Err(format!(
            "Figma 버전 조회 실패 (HTTP {})",
            response.status()
        ));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("응답 읽기 실패: {}", e))?;
    Ok(body)
}

/// Figma 파일 버전 저장
#[tauri::command]
async fn figma_save_version(token: String, file_key: String, description: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    let url = format!("https://api.figma.com/v1/files/{}/versions", file_key);
    let response = client
        .post(&url)
        .header("X-Figma-Token", &token)
        .json(&serde_json::json!({ "description": description }))
        .send()
        .await
        .map_err(|e| format!("버전 저장 요청 실패: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("버전 저장 실패 (HTTP {}): {}", status, body));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("응답 읽기 실패: {}", e))?;
    Ok(body)
}

/// Figma 파일의 썸네일/페이지 이미지를 가져옴 (비공개 파일도 PAT으로 접근 가능)
#[tauri::command]
async fn figma_get_images(token: String, file_key: String) -> Result<String, String> {
    let client = reqwest::Client::new();

    // 먼저 파일의 페이지 노드 ID를 가져옴
    let file_url = format!("https://api.figma.com/v1/files/{}?depth=1", file_key);
    let file_resp = client
        .get(&file_url)
        .header("X-Figma-Token", &token)
        .send()
        .await
        .map_err(|e| format!("파일 조회 실패: {}", e))?;

    if !file_resp.status().is_success() {
        return Err(format!("Figma 파일 접근 실패 (HTTP {}). 토큰 또는 파일 키를 확인해주세요.", file_resp.status()));
    }

    let file_body: Value = file_resp
        .json()
        .await
        .map_err(|e| format!("파일 JSON 파싱 실패: {}", e))?;

    // 페이지 노드 ID 수집
    let mut node_ids: Vec<String> = Vec::new();
    if let Some(document) = file_body.get("document") {
        if let Some(children) = document.get("children").and_then(|c| c.as_array()) {
            for child in children {
                if let Some(id) = child.get("id").and_then(|i| i.as_str()) {
                    node_ids.push(id.to_string());
                }
            }
        }
    }

    if node_ids.is_empty() {
        return Err("파일에 페이지가 없습니다.".to_string());
    }

    // 이미지 렌더링 요청
    let ids_param = node_ids.join(",");
    let img_url = format!(
        "https://api.figma.com/v1/images/{}?ids={}&format=png&scale=1",
        file_key, ids_param
    );
    let img_resp = client
        .get(&img_url)
        .header("X-Figma-Token", &token)
        .send()
        .await
        .map_err(|e| format!("이미지 요청 실패: {}", e))?;

    if !img_resp.status().is_success() {
        return Err(format!("이미지 렌더링 실패 (HTTP {})", img_resp.status()));
    }

    let img_body = img_resp
        .text()
        .await
        .map_err(|e| format!("이미지 응답 읽기 실패: {}", e))?;

    // { "images": { "nodeId": "url", ... }, "pages": [...] } 형태 + 파일 이름 추가
    let file_name = file_body.get("name").and_then(|n| n.as_str()).unwrap_or("Untitled");
    let result = format!(r#"{{"images":{}, "fileName":"{}"}}"#,
        serde_json::from_str::<Value>(&img_body)
            .ok()
            .and_then(|v| v.get("images").cloned())
            .map(|v| v.to_string())
            .unwrap_or_else(|| "{}".to_string()),
        file_name
    );

    Ok(result)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![create_project_files, figma_get_me, figma_check_scopes, figma_get_comments, figma_get_versions, figma_get_images, figma_save_version])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
