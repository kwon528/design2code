import { Command } from "@tauri-apps/plugin-shell";

export interface GitHubUser {
  login: string;
  avatar_url: string;
  name: string | null;
}

export interface FigmaUser {
  handle: string;
  email: string;
}

/**
 * GitHub 연결: gh CLI의 기존 인증을 활용
 * - gh auth token → 토큰 가져오기
 * - gh api user → 사용자 정보 가져오기
 */
export async function connectGitHub(): Promise<{
  token: string;
  user: GitHubUser;
}> {
  // 1. gh auth token으로 토큰 가져오기
  const tokenResult = await Command.create("gh", [
    "auth",
    "token",
  ]).execute();

  if (tokenResult.code !== 0) {
    throw new Error(
      "GitHub CLI 인증이 필요합니다. 터미널에서 `gh auth login`을 실행하세요."
    );
  }

  const token = tokenResult.stdout.trim();

  // 2. gh api user로 사용자 정보 가져오기
  const userResult = await Command.create("gh", [
    "api",
    "user",
  ]).execute();

  if (userResult.code !== 0) {
    throw new Error("GitHub 사용자 정보를 가져올 수 없습니다.");
  }

  const user: GitHubUser = JSON.parse(userResult.stdout);

  return { token, user };
}

/**
 * Figma 연결: Personal Access Token으로 인증 + 권한 검증
 * - Tauri Rust 커맨드로 Figma API 호출 (CORS 우회)
 */
export async function connectFigma(
  token: string,
  fileKey?: string
): Promise<{ user: FigmaUser }> {
  const { invoke } = await import("@tauri-apps/api/core");

  // 1. 사용자 정보 조회 (current_user:read 확인)
  const body = await invoke<string>("figma_get_me", { token });
  const user: FigmaUser = JSON.parse(body);

  // 2. 추가 권한 검증 (file_key가 있으면 파일 관련 권한도 확인)
  await invoke<string>("figma_check_scopes", {
    token,
    fileKey: fileKey || "",
  });

  return { user };
}
