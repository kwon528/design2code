export interface FigmaVersion {
  id: string;
  label: string | null;
  description: string | null;
  created_at: string;
  user: { handle: string; id: string };
}

export interface ApprovalInfo {
  approved: boolean;
  version?: string;
  approvedBy?: string;
  approvedAt?: string;
  versionLabel?: string;
}

/**
 * Figma 버전 히스토리에서 승인 패턴을 찾음.
 * 버전 제목(label)에 "v1.0" 같은 버전 번호가 포함되어 있으면 승인으로 간주.
 * 예: "v1.0 - auth 로그인/회원가입", "v2.0", "v1.0 승인"
 */
export async function checkFigmaApproval(
  token: string,
  fileKey: string
): Promise<ApprovalInfo> {
  const { invoke } = await import("@tauri-apps/api/core");

  // 버전 히스토리에서 확인
  try {
    const body = await invoke<string>("figma_get_versions", {
      token,
      fileKey,
    });
    const data = JSON.parse(body);
    const versions: FigmaVersion[] = data.versions || [];

    // 제목(label)에 v{VERSION} 패턴이 있는 최신 버전 찾기
    const versionPattern = /v?([\d]+(?:\.[\d]+)*)/i;

    for (const ver of versions) {
      if (ver.label) {
        const match = ver.label.match(versionPattern);
        if (match) {
          return {
            approved: true,
            version: match[1],
            approvedBy: ver.user.handle,
            approvedAt: ver.created_at,
            versionLabel: ver.label,
          };
        }
      }
    }
  } catch {
    // 버전 API 실패 시 댓글 fallback
  }

  // 댓글에서도 확인 (하위 호환)
  try {
    const body = await invoke<string>("figma_get_comments", {
      token,
      fileKey,
    });
    const data = JSON.parse(body);
    const comments: Array<{ message: string; created_at: string; user: { handle: string }; resolved_at: string | null }> = data.comments || [];

    const approvalPattern = /\/approved\s+v?([\d.]+)/i;
    for (const comment of comments.reverse()) {
      const match = comment.message.match(approvalPattern);
      if (match) {
        return {
          approved: true,
          version: match[1],
          approvedBy: comment.user.handle,
          approvedAt: comment.created_at,
        };
      }
    }
  } catch {
    // 댓글 API도 실패
  }

  return { approved: false };
}
