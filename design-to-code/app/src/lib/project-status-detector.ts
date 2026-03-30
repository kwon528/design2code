/**
 * 프로젝트 상태 자동 감지
 *
 * 프로젝트 선택 시 실제 파일/API 상태를 확인하여 파이프라인 단계를 자동 업데이트.
 * 시나리오 존재, BPMN 존재, Figma 연결, 승인 상태, Git push 여부를 확인.
 */

import { Command } from "@tauri-apps/plugin-shell";
import type { Project } from "./projects";
import { saveProject } from "./projects";

export type DetectedStatus = Project["status"];

interface DetectionResult {
  status: DetectedStatus;
  hasScenarios: boolean;
  hasBpmn: boolean;
  hasFigma: boolean;
  hasApproval: boolean;
  isPushed: boolean;
  approvalVersion?: string;
  approvalBy?: string;
}

export async function detectProjectStatus(project: Project): Promise<DetectionResult> {
  const scenariosDir = `${project.path}/${project.slug}-scenarios`;

  // 병렬로 모든 상태 확인
  const [scenarioCount, bpmnCount, gitStatus, approvalInfo] = await Promise.all([
    countFiles(`${scenariosDir}/scenarios`, "*.md", ["overview.md"]),
    countFiles(`${scenariosDir}/bpmn`, "*.bpmn"),
    checkGitPushed(scenariosDir),
    checkApproval(project),
  ]);

  const hasScenarios = scenarioCount > 0;
  const hasBpmn = bpmnCount > 0;
  const hasFigma = !!project.figmaFileKey;
  const hasApproval = approvalInfo.approved;
  const isPushed = gitStatus;

  // 상태 결정 (높은 단계부터)
  let status: DetectedStatus = "created";
  if (hasScenarios) status = "scenarios-ready";
  if (hasScenarios && hasBpmn) status = "bpmn-generated";
  if (hasScenarios && hasBpmn && hasFigma) status = "figma-linked";
  if (hasApproval) status = "dev-started";

  // 기존 status가 더 높으면 유지 (completed 등)
  const statusOrder: DetectedStatus[] = ["created", "scenarios-ready", "bpmn-generated", "figma-linked", "dev-started", "completed"];
  const currentIdx = statusOrder.indexOf(project.status);
  const detectedIdx = statusOrder.indexOf(status);
  if (currentIdx > detectedIdx) {
    status = project.status;
  }

  return {
    status,
    hasScenarios,
    hasBpmn,
    hasFigma,
    hasApproval,
    isPushed,
    approvalVersion: approvalInfo.version,
    approvalBy: approvalInfo.approvedBy,
  };
}

/**
 * 프로젝트 상태를 감지하고 변경이 있으면 저장
 */
export async function detectAndUpdateProject(project: Project): Promise<{ project: Project; result: DetectionResult }> {
  const result = await detectProjectStatus(project);

  const needsUpdate = project.status !== result.status || project.pushed !== result.isPushed;

  if (needsUpdate) {
    const updated = { ...project, status: result.status, pushed: result.isPushed };
    saveProject(updated);
    // 승인 정보도 localStorage에 저장
    if (result.hasApproval) {
      localStorage.setItem(`dtc-approval-${project.id}`, JSON.stringify({
        approved: true,
        version: result.approvalVersion,
        approvedBy: result.approvalBy,
      }));
    }
    return { project: updated, result };
  }

  return { project, result };
}

// --- Internal helpers ---

async function countFiles(dir: string, pattern: string, exclude?: string[]): Promise<number> {
  try {
    const excludeGrep = exclude?.map((f) => `| grep -v ${f}`).join(" ") || "";
    const result = await Command.create("bash", [
      "-c",
      `ls '${dir}/'${pattern} 2>/dev/null ${excludeGrep} | wc -l`,
    ]).execute();
    return parseInt((result.stdout || "0").trim(), 10);
  } catch {
    return 0;
  }
}

async function checkGitPushed(dir: string): Promise<boolean> {
  try {
    const result = await Command.create("bash", [
      "-c",
      `cd '${dir}' && git remote -v 2>/dev/null | head -1`,
    ]).execute();
    return (result.stdout || "").trim().length > 0;
  } catch {
    return false;
  }
}

async function checkApproval(project: Project): Promise<{ approved: boolean; version?: string; approvedBy?: string }> {
  if (!project.figmaFileKey) return { approved: false };

  // localStorage에서 토큰 가져오기
  let token: string | null = null;
  try {
    const authData = JSON.parse(localStorage.getItem("dtc-auth") || "{}");
    token = authData.connections?.figma?.token || null;
  } catch {
    return { approved: false };
  }

  if (!token) return { approved: false };

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const body = await invoke<string>("figma_get_versions", {
      token,
      fileKey: project.figmaFileKey,
    });
    const data = JSON.parse(body);
    const versions = data.versions || [];
    const versionPattern = /v?([\d]+(?:\.[\d]+)*)/i;

    for (const ver of versions) {
      if (ver.label) {
        const match = ver.label.match(versionPattern);
        if (match) {
          return { approved: true, version: match[1], approvedBy: ver.user?.handle };
        }
      }
    }
  } catch {
    // API 실패 시 localStorage에서 복원
    try {
      const saved = localStorage.getItem(`dtc-approval-${project.id}`);
      if (saved) {
        const info = JSON.parse(saved);
        if (info.approved) return info;
      }
    } catch {}
  }

  return { approved: false };
}
