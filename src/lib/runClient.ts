import JSZip from 'jszip';
import type {
  AgentConfig,
  AgentEvent,
  AgentId,
  ArchitectureSpec,
  AuditLogEntry,
  DesignSpec,
  PRD,
  Project,
  ProjectSnapshot,
  ReviewFinding,
  TestCase,
  TokenUsage,
  VirtualFile,
} from '../../packages/shared/schemas';
import { useStudioStore } from '../store/useStudioStore';

let activeAbortController: AbortController | null = null;

export interface RunErrorPayload {
  source: 'build' | 'runtime' | 'test' | 'console';
  message: string;
  stack?: string;
  file?: string;
  line?: number;
}

export async function abortActiveRun() {
  const store = useStudioStore.getState();
  const runId = store.currentRunId;
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (runId) {
    fetch(`/api/runs/${encodeURIComponent(runId)}/abort`, { method: 'POST' }).catch(() => {});
  }
  store.setRunState({ isRunning: false, isPatching: false, currentRunId: null });
  store.addTerminalLog('[studio] Run aborted by user.');
  store.addToast({ type: 'warn', title: 'Run stopped', message: 'Agent execution was aborted cleanly.' });
}

export async function executeGenerationRun(params: {
  projectId: string;
  prompt: string;
  stack: string[];
  planningOnly: boolean;
  refineMode: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}) {
  const store = useStudioStore.getState();
  const project = store.projects.find((p) => p.id === params.projectId);
  if (!project) return;

  if (activeAbortController) {
    activeAbortController.abort();
  }
  const controller = new AbortController();
  activeAbortController = controller;

  store.clearEvents();
  store.resetAgentStatuses();
  store.setRunState({
    isRunning: true,
    isPatching: false,
    patchIteration: 0,
    tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 },
  });
  store.updateProjectData(params.projectId, { status: 'Building' });
  store.addTerminalLog(
    `[run] Starting ${params.planningOnly ? 'Planning-Only' : params.refineMode ? 'Refinement' : 'Full Build'} pipeline...`
  );

  const partialConfigs: Partial<Record<AgentId, Partial<AgentConfig>>> = {};
  for (const [id, cfg] of Object.entries(store.agentConfigs)) {
    partialConfigs[id as AgentId] = {
      model: cfg.model,
      temperature: cfg.temperature,
      maxTokens: cfg.maxTokens,
      systemPrompt: cfg.systemPrompt,
    };
  }

  let cumulativeTokens: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
  };

  try {
    const response = await fetch('/api/runs/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        projectId: params.projectId,
        prompt: params.prompt,
        stack: params.stack,
        planningOnly: params.planningOnly,
        refineMode: params.refineMode,
        imageBase64: params.imageBase64,
        imageMimeType: params.imageMimeType,
        existingFiles: params.refineMode ? project.files : undefined,
        existingPrd: params.refineMode ? project.prd : undefined,
        budget: store.budget,
        agentConfigs: partialConfigs,
      }),
    });

    if (!response.ok || !response.body) {
      const errText = await response.text();
      throw new Error(errText || `HTTP ${response.status} starting generation run`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const processBlock = (rawBlock: string) => {
      const lines = rawBlock.split('\n');
      let eventType = 'message';
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      const data = JSON.parse(dataLines.join('\n'));

      if (eventType === 'run_started') {
        store.setRunState({ currentRunId: data.runId });
        store.addTerminalLog(`[run:${data.runId.slice(0, 8)}] LangGraph stream connected.`);
      } else if (eventType === 'agent_event') {
        const ev = data as AgentEvent;
        store.addEvent(ev);
        store.addTerminalLog(`[${ev.agent}] ${ev.message}`);
        if (ev.tokenUsage) {
          cumulativeTokens = {
            inputTokens: cumulativeTokens.inputTokens + ev.tokenUsage.inputTokens,
            outputTokens: cumulativeTokens.outputTokens + ev.tokenUsage.outputTokens,
            totalTokens: cumulativeTokens.totalTokens + ev.tokenUsage.totalTokens,
            estimatedCostUsd: Number(
              (cumulativeTokens.estimatedCostUsd + ev.tokenUsage.estimatedCostUsd).toFixed(6)
            ),
          };
          store.setRunState({ tokenUsage: cumulativeTokens });
        }
      } else if (eventType === 'audit_log') {
        store.addAuditEntry(params.projectId, data as AuditLogEntry);
      } else if (eventType === 'run_complete') {
        const payload = data as {
          runId: string;
          prd: PRD | null;
          design: DesignSpec | null;
          architecture: ArchitectureSpec | null;
          files: VirtualFile[];
          testCases: TestCase[];
          reviewFindings: ReviewFinding[];
          tokenUsage: TokenUsage;
        };

        const currentProj = useStudioStore
          .getState()
          .projects.find((p) => p.id === params.projectId);
        const snapCount = (currentProj?.snapshots.length ?? 0) + 1;
        const snapshot: ProjectSnapshot = {
          id: `snap-${Date.now()}`,
          label: `v${snapCount}.0 ${params.refineMode ? 'Refinement' : params.planningOnly ? 'PRD Plan' : 'Build'}`,
          timestamp: new Date().toISOString(),
          prompt: params.prompt,
          files: payload.files,
          prd: payload.prd ?? undefined,
          tokenUsage: payload.tokenUsage,
        };

        store.updateProjectData(params.projectId, {
          name: payload.prd?.title || currentProj?.name || 'Generated App',
          description: payload.prd?.summary || params.prompt,
          status: params.planningOnly ? 'Ready' : 'Live',
          prd: payload.prd ?? undefined,
          design: payload.design ?? undefined,
          architecture: payload.architecture ?? undefined,
          files: payload.files.length > 0 ? payload.files : currentProj?.files ?? [],
          tests: payload.testCases,
          reviewFindings: payload.reviewFindings,
          snapshots: [snapshot, ...(currentProj?.snapshots ?? [])],
        });

        store.setRunState({
          isRunning: false,
          currentRunId: null,
          tokenUsage: payload.tokenUsage,
        });
        store.addTerminalLog(
          `[run] Completed cleanly (${payload.files.length} files, ${payload.tokenUsage.totalTokens.toLocaleString()} tokens).`
        );
        store.addToast({
          type: 'success',
          title: params.planningOnly ? 'PRD Plan Ready' : 'Application Built',
          message: `${payload.prd?.title || 'Project'} compiled with ${payload.files.length} files.`,
        });
      } else if (eventType === 'run_error') {
        const errPayload = data as { aborted?: boolean; message: string };
        store.updateProjectData(params.projectId, {
          status: errPayload.aborted ? 'Ready' : 'Error',
        });
        store.setRunState({ isRunning: false, currentRunId: null });
        store.addTerminalLog(`[error] ${errPayload.message}`);
        store.addToast({
          type: errPayload.aborted ? 'warn' : 'error',
          title: errPayload.aborted ? 'Run Cancelled' : 'Pipeline Error',
          message: errPayload.message,
        });
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) {
        if (part.trim()) processBlock(part);
      }
    }
  } catch (err) {
    if (!controller.signal.aborted) {
      const message = err instanceof Error ? err.message : String(err);
      store.updateProjectData(params.projectId, { status: 'Error' });
      store.addTerminalLog(`[error] ${message}`);
      store.addToast({ type: 'error', title: 'Generation Failed', message });
    }
    store.setRunState({ isRunning: false, currentRunId: null });
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}

export async function executeSelfHealLoop(
  projectId: string,
  initialErrors: RunErrorPayload[],
  onPatchedReload?: () => void
): Promise<boolean> {
  const store = useStudioStore.getState();
  if (store.isPatching || store.isRunning) return false;

  const maxIterations = Math.min(3, store.budget.maxPatchIterations || 3);
  let currentErrors = initialErrors;

  store.setRunState({ isPatching: true, patchIteration: 1 });
  store.setAgentStatus('patcher', 'running');
  store.addTerminalLog(`[patcher] Captured ${initialErrors.length} error(s). Initiating closed-loop repair...`);

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    store.setRunState({ patchIteration: iteration });
    const proj = useStudioStore.getState().projects.find((p) => p.id === projectId);
    if (!proj) break;

    try {
      const res = await fetch('/api/runs/patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          errors: currentErrors,
          files: proj.files,
          iteration,
          maxPatchIterations: maxIterations,
          agentConfig: {
            model: store.agentConfigs.patcher.model,
            systemPrompt: store.agentConfigs.patcher.systemPrompt,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Patcher HTTP ${res.status}`);
      }

      for (const ev of (data.events ?? []) as AgentEvent[]) {
        store.addEvent(ev);
      }
      for (const audit of (data.auditLogs ?? []) as AuditLogEntry[]) {
        store.addAuditEntry(projectId, audit);
      }

      if (data.escalateToUser || !data.patches || data.patches.length === 0) {
        store.setAgentStatus('patcher', 'error');
        store.updateProjectData(projectId, { status: 'Error' });
        store.setRunState({ isPatching: false });
        store.addToast({
          type: 'error',
          title: 'Patcher Escalation',
          message: data.escalationReason || data.diagnosis || 'Manual intervention required.',
        });
        return false;
      }

      // Apply minimal patched files
      for (const p of data.patches as Array<{
        path: string;
        updatedContent: string;
        unifiedDiff?: string;
      }>) {
        store.updateProjectFile(projectId, p.path, p.updatedContent);
        store.addTerminalLog(`[patcher] Patched ${p.path} (attempt ${iteration}/${maxIterations})`);
        if (p.unifiedDiff) {
          store.addTerminalLog(p.unifiedDiff.split('\n').slice(0, 12).join('\n'));
        }
      }

      // Re-verify bundle compilation immediately
      const updatedProj = useStudioStore.getState().projects.find((p) => p.id === projectId);
      const bundleCheckRes = await fetch('/api/runtime/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: updatedProj?.files ?? [] }),
      });
      const bundleCheck = await bundleCheckRes.json();

      if (bundleCheck.ok) {
        // Run tests on repaired code
        const testRes = await fetch('/api/runtime/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: updatedProj?.files ?? [],
            cases: updatedProj?.tests ?? [],
          }),
        });
        const testJson = testRes.ok ? await testRes.json() : { testCases: updatedProj?.tests ?? [] };

        const snapCount = (updatedProj?.snapshots.length ?? 0) + 1;
        const recoverySnap: ProjectSnapshot = {
          id: `snap-patch-${Date.now()}`,
          label: `v${snapCount}.0 Auto-Patched (Attempt ${iteration})`,
          timestamp: new Date().toISOString(),
          prompt: `Patcher fix: ${data.rootCause}`,
          files: updatedProj?.files ?? [],
          prd: updatedProj?.prd,
          tokenUsage: data.tokenUsage ?? {
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            estimatedCostUsd: 0,
          },
        };

        store.updateProjectData(projectId, {
          status: 'Live',
          tests: testJson.testCases,
          snapshots: [recoverySnap, ...(updatedProj?.snapshots ?? [])],
        });
        store.setAgentStatus('patcher', 'done');
        store.setRunState({ isPatching: false, patchIteration: iteration });
        store.addTerminalLog(`[patcher] Self-healed cleanly on attempt ${iteration}.`);
        store.addToast({
          type: 'success',
          title: `Self-healed (attempt ${iteration}/${maxIterations})`,
          message: data.rootCause,
        });
        onPatchedReload?.();
        return true;
      }

      currentErrors = bundleCheck.errors ?? [{ source: 'build', message: 'Re-bundle failed after patch' }];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      store.addTerminalLog(`[patcher:error] ${msg}`);
      currentErrors = [{ source: 'runtime', message: msg }];
    }
  }

  store.setAgentStatus('patcher', 'error');
  store.updateProjectData(projectId, { status: 'Error' });
  store.setRunState({ isPatching: false });
  store.addToast({
    type: 'error',
    title: 'Patcher Escalated After 3 Attempts',
    message: 'Automatic self-healing reached max retries. Inspect the error details in Agent Stream.',
  });
  return false;
}

export async function exportProjectAsZip(project: Project) {
  const zip = new JSZip();
  for (const file of project.files) {
    const clean = file.path.replace(/^\/project\//, '').replace(/^\/+/, '');
    zip.file(clean, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'agentic-app'}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
