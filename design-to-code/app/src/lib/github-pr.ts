import type { Project } from "./projects";

export interface PullRequest {
  number: number;
  title: string;
  state: string; // "open" | "closed" | "merged"
  author: string;
  createdAt: string;
  url: string;
  repoName: string;
  labels: string[];
}

/**
 * gh pr list 실행 (Tauri shell - bash 래핑)
 */
async function runGhPrList(
  owner: string,
  repo: string
): Promise<PullRequest[]> {
  try {
    const { Command } = await import("@tauri-apps/plugin-shell");
    const cmd = `gh pr list --repo '${owner}/${repo}' --state all --json number,title,state,author,createdAt,url,labels --limit 10 2>&1`;
    const result = await Command.create("bash", ["-c", cmd]).execute();

    if (result.code !== 0) {
      console.warn(`gh pr list failed for ${owner}/${repo}:`, result.stderr);
      return [];
    }

    const raw = JSON.parse(result.stdout);
    if (!Array.isArray(raw)) return [];

    return raw.map((item: Record<string, unknown>) => ({
      number: item.number as number,
      title: item.title as string,
      state: mapState(item.state as string),
      author:
        typeof item.author === "object" && item.author !== null
          ? (item.author as Record<string, string>).login || "unknown"
          : String(item.author || "unknown"),
      createdAt: item.createdAt as string,
      url: item.url as string,
      repoName: repo,
      labels: Array.isArray(item.labels)
        ? item.labels.map((l: unknown) =>
            typeof l === "object" && l !== null
              ? (l as Record<string, string>).name || ""
              : String(l)
          )
        : [],
    }));
  } catch (err) {
    console.warn(`gh pr list error for ${owner}/${repo}:`, err);
    return [];
  }
}

/**
 * gh pr list의 state를 정규화 (OPEN, CLOSED, MERGED → open, closed, merged)
 */
function mapState(state: string): string {
  const s = state.toUpperCase();
  if (s === "MERGED") return "merged";
  if (s === "CLOSED") return "closed";
  return "open";
}

/**
 * 특정 repo의 PR 목록 조회
 */
export async function getRepoPRs(
  owner: string,
  repo: string
): Promise<PullRequest[]> {
  return runGhPrList(owner, repo);
}

/**
 * 프로젝트의 모든 repo에서 PR 목록 조회
 */
export async function getProjectPRs(
  project: Project
): Promise<PullRequest[]> {
  const owner = project.githubOwner;
  if (!owner) return [];

  const repoNames: string[] = [];
  if (project.repos.scenarios?.name) repoNames.push(project.repos.scenarios.name);
  if (project.repos.dev?.name) repoNames.push(project.repos.dev.name);
  if (project.repos.demo?.name) repoNames.push(project.repos.demo.name);

  if (repoNames.length === 0) return [];

  const results = await Promise.all(
    repoNames.map((repo) => runGhPrList(owner, repo))
  );

  // 병합 후 createdAt 기준 내림차순
  const all = results.flat();
  all.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return all;
}
