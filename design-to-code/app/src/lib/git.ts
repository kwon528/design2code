export interface GitStatus {
  initialized: boolean;
  hasChanges: boolean;
  hasRemote: boolean;
  summary: string;
  files: string[];
}

export async function getGitStatus(repoPath: string): Promise<GitStatus> {
  try {
    const { Command } = await import("@tauri-apps/plugin-shell");
    const safePath = repoPath.replace(/'/g, "'\\''");

    // git 초기화 확인
    const initCheck = await Command.create("bash", [
      "-c", `git -C '${safePath}' rev-parse --git-dir 2>&1`,
    ]).execute();

    if ((initCheck.code ?? -1) !== 0) {
      return { initialized: false, hasChanges: false, hasRemote: false, summary: "Git 미초기화", files: [] };
    }

    // remote 확인
    const remoteCheck = await Command.create("bash", [
      "-c", `git -C '${safePath}' remote get-url origin 2>&1`,
    ]).execute();
    const hasRemote = (remoteCheck.code ?? -1) === 0;

    // status 확인 (-uall: untracked 파일도 개별 표시)
    const result = await Command.create("bash", [
      "-c", `git -C '${safePath}' status --porcelain -uall 2>&1 | head -200`,
    ]).execute();

    const lines = result.stdout.trim().split("\n").filter(Boolean);
    if (lines.length === 0) {
      return { initialized: true, hasChanges: false, hasRemote, summary: "변경 없음", files: [] };
    }

    const files = lines.map((line) => line.substring(3).trim());
    return {
      initialized: true,
      hasChanges: true,
      hasRemote,
      summary: `${files.length}개 파일 변경`,
      files,
    };
  } catch {
    return { initialized: false, hasChanges: false, hasRemote: false, summary: "상태 확인 실패", files: [] };
  }
}

export async function initGit(repoPath: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { Command } = await import("@tauri-apps/plugin-shell");
    const safePath = repoPath.replace(/'/g, "'\\''");
    const result = await Command.create("bash", [
      "-c", `git -C '${safePath}' init 2>&1`,
    ]).execute();
    if ((result.code ?? -1) !== 0) {
      return { success: false, error: result.stderr || result.stdout };
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function commitAndPush(
  repoPath: string,
  message: string,
  onOutput?: (text: string) => void,
  repoUrl?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { Command } = await import("@tauri-apps/plugin-shell");
    const safePath = repoPath.replace(/'/g, "'\\''");
    const safeMessage = message.replace(/'/g, "'\\''");

    const run = async (cmd: string): Promise<{ code: number; stdout: string; stderr: string }> => {
      const result = await Command.create("bash", ["-c", cmd]).execute();
      return { code: result.code ?? -1, stdout: result.stdout, stderr: result.stderr };
    };

    // remote 확인 — 없으면 자동 설정
    const remoteCheck = await run(`git -C '${safePath}' remote get-url origin 2>&1`);
    if (remoteCheck.code !== 0) {
      if (!repoUrl) {
        return { success: false, error: "remote가 설정되지 않았습니다. 먼저 대시보드에서 GitHub Push를 해주세요." };
      }
      onOutput?.("remote 설정 중...\n");
      // gh auth token으로 인증 URL 생성
      const authToken = await run("gh auth token 2>&1");
      const remoteUrlWithAuth = authToken.code === 0
        ? repoUrl.replace("https://github.com/", `https://x-access-token:${authToken.stdout.trim()}@github.com/`) + ".git"
        : repoUrl + ".git";
      await run(`git -C '${safePath}' remote add origin '${remoteUrlWithAuth}' 2>&1`);
      onOutput?.("remote 설정 완료\n");
    }

    // git add
    onOutput?.("add 중...\n");
    const addResult = await run(`git -C '${safePath}' add -A 2>&1`);
    if (addResult.code !== 0) {
      return { success: false, error: `git add 실패: ${addResult.stderr}` };
    }
    onOutput?.("add 완료\n");

    // git commit
    onOutput?.("commit 중...\n");
    const commitResult = await run(`git -C '${safePath}' commit -m '${safeMessage}' 2>&1`);
    if (commitResult.code !== 0) {
      if (commitResult.stdout.includes("nothing to commit") || commitResult.stderr.includes("nothing to commit")) {
        onOutput?.("변경사항이 없습니다.\n");
        return { success: true };
      }
      return { success: false, error: `git commit 실패: ${commitResult.stderr || commitResult.stdout}` };
    }
    onOutput?.("commit 완료\n");

    // git push
    onOutput?.("push 중...\n");
    const pushResult = await run(`git -C '${safePath}' push 2>&1`);
    if (pushResult.code !== 0) {
      const pushUpstream = await run(`git -C '${safePath}' push -u origin HEAD 2>&1`);
      if (pushUpstream.code !== 0) {
        return { success: false, error: `git push 실패: ${pushUpstream.stderr || pushUpstream.stdout}` };
      }
    }
    onOutput?.("push 완료!\n");

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}
