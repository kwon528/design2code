import { Command } from "@tauri-apps/plugin-shell";
import { addActivity } from "./activity";

export interface Project {
  id: string;
  name: string;
  slug: string;
  type: "fullstack" | "frontend-only" | "backend-only";
  description: string;
  githubOwner: string;
  path: string;
  status: "created" | "scenarios-ready" | "bpmn-generated" | "figma-linked" | "dev-started" | "completed";
  createdAt: string;
  pushed: boolean;
  repos: {
    scenarios?: { name: string; url: string };
    dev?: { name: string; url: string };
    demo?: { name: string; url: string };
  };
  figmaFileKey?: string;
}

const STORAGE_KEY = "dtc-projects";

export function getProjects(): Project[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveProject(project: Project) {
  const projects = getProjects();
  const idx = projects.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    projects[idx] = project;
  } else {
    projects.push(project);
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

export function getProject(id: string): Project | undefined {
  return getProjects().find((p) => p.id === id);
}

export function deleteProject(id: string) {
  const project = getProjects().find((p) => p.id === id);
  const projects = getProjects().filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  if (project) {
    addActivity({
      projectId: id,
      projectName: project.name,
      action: "deleted",
      description: "프로젝트 삭제",
    });
  }
}

/**
 * 프로젝트 로컬 파일 삭제 (Tauri shell로 rm -rf)
 */
export async function deleteProjectFiles(projectPath: string): Promise<void> {
  if (!projectPath || projectPath === "." || projectPath === "/") {
    throw new Error("잘못된 경로입니다.");
  }
  const { Command } = await import("@tauri-apps/plugin-shell");
  const result = await Command.create("bash", [
    "-c",
    `rm -rf '${projectPath.replace(/'/g, "'\\''")}'`,
  ]).execute();
  if (result.code !== 0) {
    throw new Error(result.stderr || "파일 삭제 실패");
  }
}

/**
 * 프로젝트 생성 — localStorage 저장 + 로컬 파일 생성 (Tauri 커맨드)
 */
export async function createProject(params: {
  name: string;
  slug: string;
  type: "fullstack" | "frontend-only" | "backend-only";
  description: string;
  githubOwner: string;
  path: string;
}): Promise<Project> {
  const { name, slug, type, description, githubOwner, path } = params;

  // Tauri 커맨드로 로컬 파일 생성 (템플릿 복사 + 플레이스홀더 치환)
  const { invoke } = await import("@tauri-apps/api/core");
  const createdPath = await invoke<string>("create_project_files", {
    path: path || ".",
    slug,
    name,
    projectType: type,
    description,
    githubOwner,
  });

  const project: Project = {
    id: crypto.randomUUID(),
    name,
    slug,
    type,
    description,
    githubOwner,
    path: createdPath,
    status: "created",
    createdAt: new Date().toISOString(),
    pushed: false,
    repos: {
      scenarios: { name: `${slug}-scenarios`, url: "" },
      dev: { name: `${slug}-dev`, url: "" },
      demo: { name: `${slug}-demo`, url: "" },
    },
  };

  saveProject(project);
  addActivity({
    projectId: project.id,
    projectName: project.name,
    action: "created",
    description: "프로젝트 생성",
  });
  return project;
}

/**
 * 기존 GitHub Repo를 clone하여 프로젝트로 Import
 */
export async function importProject(params: {
  repoUrl: string;
  localPath: string;
  figmaFileKey?: string;
}): Promise<Project> {
  const { repoUrl, localPath, figmaFileKey } = params;

  const run = async (cmd: string): Promise<{ code: number; stdout: string; stderr: string }> => {
    const result = await Command.create("bash", ["-c", cmd]).execute();
    return { code: result.code ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  // 1. gh repo clone
  const cloneResult = await run(`gh repo clone '${repoUrl}' '${localPath.replace(/'/g, "'\\''")}'`);
  if (cloneResult.code !== 0) {
    throw new Error(`Clone 실패: ${cloneResult.stderr || cloneResult.stdout}`);
  }

  const safePath = localPath.replace(/'/g, "'\\''");

  // 2. 디렉토리 구조 분석
  const scenariosResult = await run(`ls '${safePath}'/scenarios/*.md 2>/dev/null | wc -l`);
  const scenarioCount = parseInt(scenariosResult.stdout.trim()) || 0;

  const bpmnResult = await run(`ls '${safePath}'/bpmn/*.bpmn 2>/dev/null | wc -l`);
  const bpmnCount = parseInt(bpmnResult.stdout.trim()) || 0;

  const claudeMdResult = await run(`test -f '${safePath}/CLAUDE.md' && echo 'yes' || echo 'no'`);
  const hasClaudeMd = claudeMdResult.stdout.trim() === "yes";

  // project.md에서 프로젝트 타입 추출
  let projectType: "fullstack" | "frontend-only" | "backend-only" = "fullstack";
  const projectMdResult = await run(`cat '${safePath}/project.md' 2>/dev/null`);
  if (projectMdResult.code === 0 && projectMdResult.stdout) {
    const typeMatch = projectMdResult.stdout.match(/type:\s*(fullstack|frontend-only|backend-only)/i);
    if (typeMatch) {
      projectType = typeMatch[1].toLowerCase() as typeof projectType;
    }
  }

  // .env에서 GITHUB_OWNER, FIGMA_FILE_KEY 추출
  let githubOwner = "";
  let envFigmaKey = "";
  const envResult = await run(`cat '${safePath}/.env' 2>/dev/null`);
  if (envResult.code === 0 && envResult.stdout) {
    const ownerMatch = envResult.stdout.match(/GITHUB_OWNER=["']?([^\s"']+)/);
    if (ownerMatch) githubOwner = ownerMatch[1];
    const figmaMatch = envResult.stdout.match(/FIGMA_FILE_KEY=["']?([^\s"']+)/);
    if (figmaMatch) envFigmaKey = figmaMatch[1];
  }

  // URL에서 owner/repo 추출
  const urlMatch = repoUrl.match(/github\.com\/([^/]+)\/([^/\s.]+)/);
  if (!githubOwner && urlMatch) {
    githubOwner = urlMatch[1];
  }
  const repoName = urlMatch ? urlMatch[2].replace(/\.git$/, "") : "";

  // slug 추출: {slug}-scenarios → slug
  const slug = repoName.replace(/-scenarios$/, "");

  // Figma file key 우선순위: 파라미터 > .env
  const finalFigmaKey = figmaFileKey || envFigmaKey;

  // 3. 파이프라인 상태 판별
  let status: Project["status"] = "created";
  if (finalFigmaKey) {
    status = "figma-linked";
  } else if (scenarioCount > 0 && bpmnCount > 0) {
    status = "bpmn-generated";
  } else if (scenarioCount > 0) {
    status = "scenarios-ready";
  }

  // 프로젝트 이름: slug을 타이틀 케이스로
  const name = slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  // 4. Project 객체 생성 + localStorage 저장
  const project: Project = {
    id: crypto.randomUUID(),
    name,
    slug,
    type: projectType,
    description: `Imported from ${repoUrl}`,
    githubOwner,
    path: localPath,
    status,
    createdAt: new Date().toISOString(),
    pushed: true,
    repos: {
      scenarios: { name: repoName, url: repoUrl },
    },
    figmaFileKey: finalFigmaKey || undefined,
  };

  saveProject(project);

  // 5. addActivity
  addActivity({
    projectId: project.id,
    projectName: project.name,
    action: "imported",
    description: `GitHub Repo Import (시나리오 ${scenarioCount}개, BPMN ${bpmnCount}개${hasClaudeMd ? ", CLAUDE.md 있음" : ""})`,
  });

  return project;
}

/**
 * Clone 없이 디렉토리 구조만 분석 (Import 미리보기용)
 */
export async function analyzeClonedRepo(localPath: string): Promise<{
  scenarioCount: number;
  bpmnCount: number;
  hasClaudeMd: boolean;
  projectType: string;
  githubOwner: string;
  figmaFileKey: string;
}> {
  const run = async (cmd: string): Promise<{ code: number; stdout: string; stderr: string }> => {
    const result = await Command.create("bash", ["-c", cmd]).execute();
    return { code: result.code ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  const safePath = localPath.replace(/'/g, "'\\''");

  const scenariosResult = await run(`ls '${safePath}'/scenarios/*.md 2>/dev/null | wc -l`);
  const scenarioCount = parseInt(scenariosResult.stdout.trim()) || 0;

  const bpmnResult = await run(`ls '${safePath}'/bpmn/*.bpmn 2>/dev/null | wc -l`);
  const bpmnCount = parseInt(bpmnResult.stdout.trim()) || 0;

  const claudeMdResult = await run(`test -f '${safePath}/CLAUDE.md' && echo 'yes' || echo 'no'`);
  const hasClaudeMd = claudeMdResult.stdout.trim() === "yes";

  let projectType = "fullstack";
  const projectMdResult = await run(`cat '${safePath}/project.md' 2>/dev/null`);
  if (projectMdResult.code === 0 && projectMdResult.stdout) {
    const typeMatch = projectMdResult.stdout.match(/type:\s*(fullstack|frontend-only|backend-only)/i);
    if (typeMatch) projectType = typeMatch[1].toLowerCase();
  }

  let githubOwner = "";
  let figmaFileKey = "";
  const envResult = await run(`cat '${safePath}/.env' 2>/dev/null`);
  if (envResult.code === 0 && envResult.stdout) {
    const ownerMatch = envResult.stdout.match(/GITHUB_OWNER=["']?([^\s"']+)/);
    if (ownerMatch) githubOwner = ownerMatch[1];
    const figmaMatch = envResult.stdout.match(/FIGMA_FILE_KEY=["']?([^\s"']+)/);
    if (figmaMatch) figmaFileKey = figmaMatch[1];
  }

  return { scenarioCount, bpmnCount, hasClaudeMd, projectType, githubOwner, figmaFileKey };
}

/**
 * GitHub에 Push — repo 생성 + git init/add/commit/remote/push 까지 한 번에
 */
export async function pushToGitHub(projectId: string): Promise<Project> {
  const project = getProject(projectId);
  if (!project) throw new Error("프로젝트를 찾을 수 없습니다.");
  if (project.pushed) throw new Error("이미 Push되었습니다.");

  const { githubOwner, slug, name, path } = project;

  const run = async (cmd: string): Promise<{ code: number; stdout: string; stderr: string }> => {
    const result = await Command.create("bash", ["-c", cmd]).execute();
    return { code: result.code ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  // 3개 repo 생성 + git init/commit/push
  const repos = [
    { key: "scenarios" as const, repoName: `${slug}-scenarios`, desc: `${name} — 시나리오 Repo (SSoT)`, localDir: `${path}/${slug}-scenarios` },
    { key: "dev" as const, repoName: `${slug}-dev`, desc: `${name} — 개발 Repo`, localDir: `${path}/${slug}-dev` },
    { key: "demo" as const, repoName: `${slug}-demo`, desc: `${name} — Demo Repo`, localDir: `${path}/${slug}-demo` },
  ];

  // gh auth token 먼저 가져오기
  const authTokenResult = await run("gh auth token 2>&1");
  const authToken = authTokenResult.code === 0 ? authTokenResult.stdout.trim() : "";

  for (const repo of repos) {
    const url = `https://github.com/${githubOwner}/${repo.repoName}`;
    const safePath = repo.localDir.replace(/'/g, "'\\''");

    // 1. GitHub repo 생성 (--confirm 없이)
    const createResult = await run(`gh repo create '${githubOwner}/${repo.repoName}' --private --description '${repo.desc.replace(/'/g, "'\\''")}' 2>&1`);

    if ((createResult.code) !== 0 && !createResult.stdout.includes("already exists") && !createResult.stderr.includes("already exists") && !createResult.stderr.includes("Name already exists")) {
      throw new Error(`${repo.repoName} 생성 실패: ${createResult.stderr || createResult.stdout}`);
    }

    // 2. 로컬 디렉토리 존재 확인
    const dirCheck = await run(`test -d '${safePath}' && echo 'yes' || echo 'no'`);
    if (dirCheck.stdout.trim() !== "yes") {
      throw new Error(`로컬 디렉토리가 없습니다: ${repo.localDir}`);
    }

    // 3. .gitignore 확인/생성
    const gitignoreCheck = await run(`test -f '${safePath}/.gitignore' && echo 'yes' || echo 'no'`);
    if (gitignoreCheck.stdout.trim() !== "yes") {
      await run(`printf '.env\\n.env.local\\nnode_modules/\\n.DS_Store\\n' > '${safePath}/.gitignore'`);
    }

    // 4. git init
    await run(`git -C '${safePath}' init 2>&1`);
    await run(`git -C '${safePath}' branch -M main 2>&1`);

    // 5. git add + commit
    await run(`git -C '${safePath}' add -A 2>&1`);
    const commitResult = await run(`git -C '${safePath}' commit -m '초기 커밋 — ${repo.desc.replace(/'/g, "'\\''")}' --allow-empty 2>&1`);

    // 6. remote 설정
    const remoteCheck = await run(`git -C '${safePath}' remote get-url origin 2>&1`);
    const remoteUrl = authToken
      ? `https://x-access-token:${authToken}@github.com/${githubOwner}/${repo.repoName}.git`
      : `https://github.com/${githubOwner}/${repo.repoName}.git`;

    if (remoteCheck.code !== 0) {
      await run(`git -C '${safePath}' remote add origin '${remoteUrl}' 2>&1`);
    } else {
      await run(`git -C '${safePath}' remote set-url origin '${remoteUrl}' 2>&1`);
    }

    // 7. git push
    const pushResult = await run(`git -C '${safePath}' push -u origin main --force 2>&1`);
    if (pushResult.code !== 0) {
      const pushErr = pushResult.stderr || pushResult.stdout;

      // workflow scope 부족 시 — .github/workflows 제외하고 재시도
      if (pushErr.includes("workflow") && pushErr.includes("without")) {
        await run(`git -C '${safePath}' rm -r --cached .github/workflows 2>/dev/null`);
        await run(`printf '\\n.github/workflows/\\n' >> '${safePath}/.gitignore'`);
        await run(`git -C '${safePath}' add -A 2>&1`);
        await run(`git -C '${safePath}' commit -m 'chore: workflow 파일 제외 (gh auth에 workflow scope 필요)' --allow-empty 2>&1`);
        const retryResult = await run(`git -C '${safePath}' push -u origin main --force 2>&1`);
        if (retryResult.code !== 0) {
          throw new Error(`${repo.repoName} push 실패: ${retryResult.stderr || retryResult.stdout}`);
        }
      } else {
        // HEAD로 재시도
        const pushRetry = await run(`git -C '${safePath}' push -u origin HEAD --force 2>&1`);
        if (pushRetry.code !== 0) {
          throw new Error(`${repo.repoName} push 실패: ${pushRetry.stderr || pushRetry.stdout}`);
        }
      }
    }

    project.repos[repo.key] = { name: repo.repoName, url };
  }

  project.pushed = true;
  saveProject(project);
  addActivity({
    projectId: project.id,
    projectName: project.name,
    action: "pushed",
    description: "GitHub Push 완료 (3개 Repo 생성 + 초기 커밋 + Push)",
  });
  return project;
}
