import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode,
  FlaskConical,
  Github,
  History,
  Laptop,
  Loader2,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Square,
  Tablet,
  Terminal as TerminalIcon,
  X,
  XCircle,
} from 'lucide-react';
import {
  PreviewMessageSchema,
  type AgentId,
  type ProjectSnapshot,
} from '../../packages/shared/schemas';
import { ensureMonacoSetup } from '../lib/monacoSetup';
import { useAvailableModels } from '../lib/modelsClient';
import {
  abortActiveRun,
  executeGenerationRun,
  executeSelfHealLoop,
  exportProjectAsZip,
  type RunErrorPayload,
} from '../lib/runClient';
import { bootAndMountWebContainer } from '../lib/webcontainerRunner';
import { useStudioStore } from '../store/useStudioStore';

const STEPPER_AGENTS: Array<{ id: AgentId; label: string }> = [
  { id: 'planner', label: 'Planner' },
  { id: 'designer', label: 'Designer' },
  { id: 'architect', label: 'Architect' },
  { id: 'coder', label: 'Coder' },
  { id: 'tester', label: 'Tester' },
  { id: 'reviewer', label: 'Reviewer' },
  { id: 'patcher', label: 'Patcher' },
];

const AGENT_COLOR_MAP: Record<AgentId, string> = {
  orchestrator: 'text-slate-400',
  planner: 'text-sky-400',
  designer: 'text-violet-400',
  architect: 'text-cyan-400',
  coder: 'text-emerald-400',
  tester: 'text-amber-400',
  reviewer: 'text-indigo-400',
  patcher: 'text-rose-400',
};

type RightTab = 'preview' | 'code' | 'tests' | 'versions';
type DeviceFrame = 'desktop' | 'tablet' | 'mobile';

function languageFromPath(path: string): string {
  if (path.endsWith('.tsx') || path.endsWith('.ts')) return 'typescript';
  if (path.endsWith('.jsx') || path.endsWith('.js')) return 'javascript';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.html')) return 'html';
  if (path.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

export function ActiveSessionView() {
  ensureMonacoSetup();

  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const setActiveView = useStudioStore((s) => s.setActiveView);
  const theme = useStudioStore((s) => s.theme);
  const runtimeMode = useStudioStore((s) => s.runtimeMode);
  const setRuntimeMode = useStudioStore((s) => s.setRuntimeMode);
  const events = useStudioStore((s) => s.events);
  const terminalLogs = useStudioStore((s) => s.terminalLogs);
  const clearTerminalLogs = useStudioStore((s) => s.clearTerminalLogs);
  const addTerminalLog = useStudioStore((s) => s.addTerminalLog);
  const isRunning = useStudioStore((s) => s.isRunning);
  const isPatching = useStudioStore((s) => s.isPatching);
  const patchIteration = useStudioStore((s) => s.patchIteration);
  const tokenUsage = useStudioStore((s) => s.tokenUsage);
  const agentStatuses = useStudioStore((s) => s.agentStatuses);
  const agentConfigs = useStudioStore((s) => s.agentConfigs);
  const updateAgentConfig = useStudioStore((s) => s.updateAgentConfig);
  const updateProjectFile = useStudioStore((s) => s.updateProjectFile);
  const updateProjectData = useStudioStore((s) => s.updateProjectData);
  const restoreSnapshot = useStudioStore((s) => s.restoreSnapshot);
  const addToast = useStudioStore((s) => s.addToast);
  const availableModels = useAvailableModels();

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const [rightTab, setRightTab] = useState<RightTab>('preview');
  const [deviceFrame, setDeviceFrame] = useState<DeviceFrame>('desktop');
  const [showStream, setShowStream] = useState(true);
  const [showTerminal, setShowTerminal] = useState(false);
  const [autoScrollStream, setAutoScrollStream] = useState(true);
  const [streamFilter, setStreamFilter] = useState<AgentId | 'all'>('all');

  const [selectedFilePath, setSelectedFilePath] = useState<string>('/project/src/App.tsx');
  const [diffMode, setDiffMode] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState('');

  // Preview bundle state
  const [bundleId, setBundleId] = useState<string | null>(null);
  const [bundleErrors, setBundleErrors] = useState<RunErrorPayload[]>([]);
  const [isBundling, setIsBundling] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);

  // Modals
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [showGithubModal, setShowGithubModal] = useState(false);
  const [showVercelModal, setShowVercelModal] = useState(false);
  const [githubToken, setGithubToken] = useState('');
  const [githubRepo, setGithubRepo] = useState('agentic-studio-app');
  const [isExportingGh, setIsExportingGh] = useState(false);

  const streamEndRef = useRef<HTMLDivElement>(null);
  const filesSignature = useMemo(
    () =>
      (project?.files ?? [])
        .map((f) => `${f.path}:${f.content.length}:${f.content.slice(0, 64)}:${f.content.slice(-64)}`)
        .join('|'),
    [project?.files]
  );

  // Keep selectedFilePath valid as project changes
  useEffect(() => {
    if (!project || project.files.length === 0) return;
    if (!project.files.some((f) => f.path === selectedFilePath)) {
      const appFile = project.files.find((f) => f.path === '/project/src/App.tsx');
      setSelectedFilePath(appFile?.path ?? project.files[0].path);
    }
  }, [project, selectedFilePath]);

  // Auto-scroll agent stream
  useEffect(() => {
    if (autoScrollStream && streamEndRef.current) {
      streamEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [events.length, autoScrollStream]);

  // Compile preview bundle whenever project files change (or on manual reload)
  const compilePreview = useCallback(async () => {
    if (!project || project.files.length === 0 || runtimeMode === 'code-only') return;
    const hasApp = project.files.some((f) => f.path === '/project/src/App.tsx');
    if (!hasApp) return;

    setIsBundling(true);
    try {
      // Attempt WebContainer mount if cross-origin isolated
      if (runtimeMode === 'auto' || runtimeMode === 'webcontainer') {
        await bootAndMountWebContainer(project.files, addTerminalLog);
      }

      const res = await fetch('/api/runtime/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: project.files }),
      });
      const data = await res.json();

      if (data.ok && data.bundleId) {
        setBundleId(data.bundleId);
        setBundleErrors([]);
        addTerminalLog(`[bundler] Compiled bundle in ${data.durationMs}ms.`);
      } else {
        const errs: RunErrorPayload[] = data.errors ?? [
          { source: 'build', message: 'Compilation failed' },
        ];
        setBundleErrors(errs);
        addTerminalLog(`[bundler:error] ${errs[0]?.message ?? 'Build failed'}`);

        // Automatically trigger Patcher on compilation failure if not already patching
        if (!useStudioStore.getState().isPatching && !useStudioStore.getState().isRunning) {
          executeSelfHealLoop(project.id, errs, () => setPreviewNonce((n) => n + 1));
        }
      }
    } catch (err) {
      addTerminalLog(`[bundler:error] ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsBundling(false);
    }
  }, [project, runtimeMode, addTerminalLog]);

  useEffect(() => {
    compilePreview();
  }, [filesSignature, previewNonce, runtimeMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen for runtime/console errors from sandboxed preview iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const parsed = PreviewMessageSchema.safeParse(event.data);
      if (!parsed.success || !project) return;
      const msg = parsed.data;

      if (msg.type === 'console' && msg.message) {
        addTerminalLog(`[preview:${msg.level || 'log'}] ${msg.message}`);
      }

      if (msg.type === 'runtime-error') {
        const errPayload: RunErrorPayload = {
          source: 'runtime',
          message: msg.message || 'Uncaught preview runtime error',
          stack: msg.stack,
          file: msg.file || '/project/src/App.tsx',
          line: msg.line,
        };
        addTerminalLog(`[preview:error] ${errPayload.message}`);
        setBundleErrors([errPayload]);

        if (!useStudioStore.getState().isPatching && !useStudioStore.getState().isRunning) {
          executeSelfHealLoop(project.id, [errPayload], () => setPreviewNonce((n) => n + 1));
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [project, addTerminalLog]);

  if (!project) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
        <p className="text-base font-medium text-slate-800 dark:text-slate-200">
          No active project selected.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm px-4 py-2"
        >
          Start from Home
        </button>
      </div>
    );
  }

  const activeFile = project.files.find((f) => f.path === selectedFilePath);
  const previousSnapFile = project.snapshots[1]?.files.find((f) => f.path === selectedFilePath) ??
    project.snapshots[0]?.files.find((f) => f.path === selectedFilePath);

  const filteredEvents =
    streamFilter === 'all' ? events : events.filter((e) => e.agent === streamFilter);

  const previewSrcDoc = useMemo(() => {
    if (!bundleId) return '';
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="stylesheet" href="/api/runtime/asset/${bundleId}.css" />
  </head>
  <body class="bg-slate-950 text-slate-100 antialiased">
    <div id="root"></div>
    <script src="/api/runtime/asset/${bundleId}.js"></script>
  </body>
</html>`;
  }, [bundleId]);

  const handleSimulateBug = () => {
    const appFile = project.files.find((f) => f.path === '/project/src/App.tsx');
    if (!appFile) {
      addToast({ type: 'warn', title: 'No App.tsx found', message: 'Generate an app first.' });
      return;
    }

    // Inject a genuine runtime TypeError inside App() render so the sandboxed iframe catches it and triggers Patcher
    const injection =
      '  // Deliberate bug injected by Simulate Bug\n  const __brokenRef: { renderValue: () => string } | undefined = undefined;\n  const __crashCheck = __brokenRef!.renderValue();\n';
    let brokenContent = appFile.content;
    if (brokenContent.includes('export default function App() {')) {
      brokenContent = brokenContent.replace(
        'export default function App() {',
        `export default function App() {\n${injection}`
      );
    } else {
      brokenContent = `${brokenContent}\n// Deliberate runtime defect\nthrow new Error("Simulated TypeError: Cannot read properties of undefined (reading 'renderValue')");\n`;
    }

    updateProjectFile(project.id, '/project/src/App.tsx', brokenContent);
    addTerminalLog('[studio] Injected deliberate runtime TypeError into /project/src/App.tsx');
    addToast({
      type: 'warn',
      title: 'Bug Simulated',
      message: 'Injected runtime defect. Patcher will capture and self-heal automatically.',
    });
    setRightTab('preview');
  };

  const handleRefineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = refinePrompt.trim();
    if (!trimmed || isRunning) return;
    setRefinePrompt('');
    await executeGenerationRun({
      projectId: project.id,
      prompt: trimmed,
      stack: project.stack,
      planningOnly: false,
      refineMode: true,
    });
  };

  const handleSaveSnapshot = () => {
    const snap: ProjectSnapshot = {
      id: `snap-manual-${Date.now()}`,
      label: `v${project.snapshots.length + 1}.0 Manual Checkpoint`,
      timestamp: new Date().toISOString(),
      prompt: project.description,
      files: project.files.map((f) => ({ ...f })),
      prd: project.prd,
      tokenUsage,
    };
    updateProjectData(project.id, { snapshots: [snap, ...project.snapshots] });
    addToast({ type: 'success', title: 'Snapshot Saved', message: snap.label });
  };

  const handleRerunTests = async () => {
    if (project.files.length === 0) return;
    const res = await fetch('/api/runtime/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: project.files, cases: project.tests ?? [] }),
    });
    const json = await res.json();
    updateProjectData(project.id, { tests: json.testCases ?? [] });
    addToast({ type: 'info', title: 'Test suite executed' });
  };

  const handleGithubPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubToken.trim() || !githubRepo.trim()) return;
    setIsExportingGh(true);
    try {
      const res = await fetch('/api/export/github', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${githubToken.trim()}`,
        },
        body: JSON.stringify({
          repoName: githubRepo.trim(),
          description: project.description.slice(0, 180),
          isPrivate: true,
          files: project.files,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'GitHub export failed');
      addToast({
        type: 'success',
        title: 'Pushed to GitHub',
        message: `Synced cleanly to ${json.repoUrl}`,
      });
      setShowGithubModal(false);
      setGithubToken('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'GitHub Push Failed',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsExportingGh(false);
    }
  };

  const copyStreamLogs = () => {
    const text = filteredEvents
      .map((ev) => `[${ev.timestamp}] [${ev.agent.toUpperCase()}] ${ev.message}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    addToast({ type: 'info', title: 'Agent stream copied' });
  };

  const downloadStreamLogs = () => {
    const blob = new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-agent-stream.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const frameWidthClass =
    deviceFrame === 'mobile' ? 'max-w-[390px]' : deviceFrame === 'tablet' ? 'max-w-[768px]' : 'w-full';

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Top Workspace Bar */}
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 flex items-center justify-between gap-3 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
            {project.name}
          </h1>
          <span
            className={`text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              project.status === 'Live'
                ? 'text-emerald-600 dark:text-emerald-400'
                : project.status === 'Building'
                  ? 'text-amber-600 dark:text-amber-400'
                  : project.status === 'Error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-sky-600 dark:text-sky-400'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                project.status === 'Live'
                  ? 'bg-emerald-500'
                  : project.status === 'Building'
                    ? 'bg-amber-500 animate-pulse'
                    : project.status === 'Error'
                      ? 'bg-rose-500'
                      : 'bg-sky-500'
              }`}
            />
            {project.status}
          </span>

          <span className="hidden md:inline text-xs text-slate-400">·</span>
          <span className="hidden md:inline text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {tokenUsage.totalTokens.toLocaleString()} tok · ${tokenUsage.estimatedCostUsd.toFixed(4)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Coder model selector"
            value={agentConfigs.coder.model}
            onChange={(e) => {
              updateAgentConfig('coder', { model: e.target.value });
              updateAgentConfig('planner', { model: e.target.value });
            }}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <optgroup label="Gemini">
              {availableModels.gemini.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </optgroup>
            {(availableModels.nvidia ?? []).length > 0 && (
              <optgroup label="NVIDIA NIM">
                {(availableModels.nvidia ?? []).map((id) => {
                  const prefixed = id.startsWith('nvidia:') ? id : `nvidia:${id}`;
                  return (
                    <option key={prefixed} value={prefixed}>
                      {prefixed}
                    </option>
                  );
                })}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => setShowTerminal((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              showTerminal
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <TerminalIcon className="w-3.5 h-3.5" />
            {showTerminal ? 'Hide Terminal' : 'Show Terminal'}
          </button>

          <button
            type="button"
            onClick={() => setShowPromptModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            System Prompt
          </button>

          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            type="button"
            onClick={() => exportProjectAsZip(project)}
            title="Download project ZIP"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            ZIP
          </button>

          <button
            type="button"
            onClick={() => setShowGithubModal(true)}
            title="Push to GitHub"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Github className="w-3.5 h-3.5" />
            GitHub
          </button>

          <button
            type="button"
            onClick={() => setShowVercelModal(true)}
            title="Deploy to Vercel"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy
          </button>

          {(isRunning || isPatching) && (
            <button
              type="button"
              onClick={abortActiveRun}
              className="inline-flex items-center gap-1.5 rounded-md bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs px-3 py-1.5 whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveView('projects')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
      </header>

      {/* Orchestrator-Driven Agent Stepper */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2 flex items-center justify-between gap-4 overflow-x-auto shrink-0">
        <div className="flex items-center gap-2 min-w-max">
          {STEPPER_AGENTS.map((step, idx) => {
            const st = agentStatuses[step.id];
            return (
              <div key={step.id} className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  {st === 'running' ? (
                    <Loader2 className="w-3.5 h-3.5 text-emerald-500 animate-spin" />
                  ) : st === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : st === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-500" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-400/60" />
                  )}
                  <span
                    className={
                      st === 'running'
                        ? 'text-emerald-600 dark:text-emerald-300 font-semibold'
                        : st === 'done'
                          ? 'text-slate-800 dark:text-slate-200'
                          : st === 'error'
                            ? 'text-rose-500'
                            : 'text-slate-500'
                    }
                  >
                    {step.label}
                    {step.id === 'patcher' && isPatching ? ` (${patchIteration}/3)` : ''}
                  </span>
                </div>
                {idx < STEPPER_AGENTS.length - 1 && (
                  <span className="text-slate-300 dark:text-slate-700">/</span>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowStream((v) => !v)}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
        >
          {showStream ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
          {showStream ? 'Collapse Stream' : 'Expand Stream'}
        </button>
      </div>

      {/* Main Split Workbench */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Agent Stream */}
        {showStream && (
          <section
            aria-label="Agent Stream"
            className="w-80 lg:w-96 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col min-h-0"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Agent Stream
                </span>
                <select
                  aria-label="Filter stream by agent"
                  value={streamFilter}
                  onChange={(e) => setStreamFilter(e.target.value as AgentId | 'all')}
                  className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  <option value="all">All Agents</option>
                  {STEPPER_AGENTS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAutoScrollStream((v) => !v)}
                  className={`text-[11px] px-1.5 py-0.5 rounded ${
                    autoScrollStream
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-slate-400'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={copyStreamLogs}
                  aria-label="Copy agent stream"
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={downloadStreamLogs}
                  aria-label="Download agent stream JSON"
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div aria-live="polite" className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {filteredEvents.length === 0 ? (
                <div className="text-slate-500 py-8 text-center space-y-1">
                  <p className="font-medium text-slate-700 dark:text-slate-300">
                    Stream idle
                  </p>
                  <p>
                    Run a generation or ask the agent to refine below to inspect live reasoning steps.
                  </p>
                </div>
              ) : (
                filteredEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase ${
                          AGENT_COLOR_MAP[ev.agent]
                        }`}
                      >
                        {ev.agent}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p
                      className={
                        ev.level === 'error'
                          ? 'text-rose-500 dark:text-rose-400 leading-relaxed'
                          : ev.level === 'warn'
                            ? 'text-amber-600 dark:text-amber-300 leading-relaxed'
                            : 'text-slate-700 dark:text-slate-300 leading-relaxed'
                      }
                    >
                      {ev.message}
                    </p>
                    {ev.filesChanged.length > 0 && (
                      <p className="font-mono text-[10px] text-slate-500 truncate">
                        {ev.filesChanged.join(', ')}
                      </p>
                    )}
                  </div>
                ))
              )}
              <div ref={streamEndRef} />
            </div>
          </section>
        )}

        {/* Right: Tabs + Bottom Terminal */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-100 dark:bg-slate-900/40">
          {/* Tab Header */}
          <div className="h-11 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'preview', label: 'Preview', icon: <Eye className="w-3.5 h-3.5" /> },
                  { id: 'code', label: 'Code', icon: <Code2 className="w-3.5 h-3.5" /> },
                  { id: 'tests', label: 'Tests', icon: <FlaskConical className="w-3.5 h-3.5" /> },
                  { id: 'versions', label: 'Versions', icon: <History className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => {
                const active = rightTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRightTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      active
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {rightTab === 'preview' && (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center rounded-md border border-slate-200 dark:border-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setDeviceFrame('desktop')}
                    aria-label="Desktop viewport"
                    className={`p-1 rounded ${
                      deviceFrame === 'desktop'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceFrame('tablet')}
                    aria-label="Tablet viewport"
                    className={`p-1 rounded ${
                      deviceFrame === 'tablet'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    <Tablet className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceFrame('mobile')}
                    aria-label="Mobile viewport"
                    className={`p-1 rounded ${
                      deviceFrame === 'mobile'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewNonce((n) => n + 1)}
                  aria-label="Reload preview"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBundling ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  disabled={isRunning || isPatching}
                  onClick={handleSimulateBug}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-300 whitespace-nowrap shrink-0"
                >
                  <Bug className="w-3.5 h-3.5" />
                  Simulate Bug
                </button>
              </div>
            )}
          </div>

          {/* Active Tab Body */}
          <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
            {rightTab === 'preview' && (
              <div className="flex-1 flex flex-col min-h-0 p-3 pb-20 overflow-hidden">
                {runtimeMode === 'code-only' ? (
                  <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col items-center justify-center p-8 text-center space-y-3">
                    <Laptop className="w-8 h-8 text-slate-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Code-Only Mode Active
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md">
                      Live iframe rendering is paused. Switch back to Sandboxed Preview Mode to compile and run the generated application live.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRuntimeMode('sandbox')}
                      className="rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs px-4 py-2"
                    >
                      Enable Sandboxed Preview
                    </button>
                  </div>
                ) : project.files.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center p-8 text-center space-y-2">
                    <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {isRunning
                        ? 'Agents are planning and writing source files...'
                        : 'No runnable files generated yet (PRD planning-only or blank workspace).'}
                    </p>
                  </div>
                ) : (
                  <div
                    className={`flex-1 mx-auto ${frameWidthClass} rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-lg flex flex-col overflow-hidden transition-all`}
                  >
                    {/* Browser URL Chrome */}
                    <div className="h-9 px-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
                      </div>
                      <div className="flex-1 max-w-md rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-0.5 text-[11px] font-mono text-slate-500 truncate text-center">
                        http://localhost:5173
                      </div>
                      <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        PORT 5173
                      </span>
                    </div>

                    {bundleErrors.length > 0 && (
                      <div className="px-3.5 py-2 bg-rose-500/10 border-b border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 truncate">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span className="truncate font-mono">{bundleErrors[0].message}</span>
                        </span>
                        {isPatching && (
                          <span className="text-[11px] font-semibold shrink-0">
                            Patcher healing ({patchIteration}/3)...
                          </span>
                        )}
                      </div>
                    )}

                    <iframe
                      key={`${bundleId}-${previewNonce}`}
                      title="Live Application Preview"
                      sandbox="allow-scripts allow-forms allow-modals"
                      srcDoc={previewSrcDoc}
                      className="flex-1 w-full bg-slate-950 border-0"
                    />
                  </div>
                )}

                {/* Floating Refinement Input */}
                <form
                  onSubmit={handleRefineSubmit}
                  className="absolute bottom-4 left-4 right-4 max-w-2xl mx-auto flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-1.5"
                >
                  <input
                    value={refinePrompt}
                    onChange={(e) => setRefinePrompt(e.target.value)}
                    placeholder="Ask the agent to refine layout, add features, or change styling..."
                    className="flex-1 bg-transparent px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isRunning || !refinePrompt.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Refine
                  </button>
                </form>
              </div>
            )}

            {rightTab === 'code' && (
              <div className="flex-1 flex min-h-0">
                {/* File Tree */}
                <aside className="w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-y-auto p-2 space-y-1">
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sandbox Files
                  </p>
                  {project.files.map((file) => {
                    const active = file.path === selectedFilePath;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedFilePath(file.path)}
                        className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-mono truncate transition-colors ${
                          active
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{file.path.replace('/project/', '')}</span>
                      </button>
                    );
                  })}
                </aside>

                {/* Monaco Code + Diff Panel */}
                <div className="flex-1 flex flex-col min-w-0 min-h-0">
                  <div className="h-9 px-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {selectedFilePath}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDiffMode((v) => !v)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                        diffMode
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {diffMode ? 'Exit Diff View' : 'Diff vs Snapshot'}
                    </button>
                  </div>

                  <div className="flex-1 min-h-0">
                    {activeFile ? (
                      diffMode ? (
                        <DiffEditor
                          theme={theme === 'dark' ? 'vs-dark' : 'light'}
                          language={languageFromPath(activeFile.path)}
                          original={previousSnapFile?.content ?? activeFile.content}
                          modified={activeFile.content}
                          options={{
                            readOnly: true,
                            minimap: { enabled: false },
                            fontSize: 13,
                          }}
                        />
                      ) : (
                        <Editor
                          theme={theme === 'dark' ? 'vs-dark' : 'light'}
                          path={activeFile.path}
                          language={languageFromPath(activeFile.path)}
                          value={activeFile.content}
                          onChange={(val) => {
                            if (typeof val === 'string') {
                              updateProjectFile(project.id, activeFile.path, val);
                            }
                          }}
                          options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            wordWrap: 'on',
                            automaticLayout: true,
                          }}
                        />
                      )
                    ) : (
                      <div className="p-6 text-xs text-slate-500">Select a file to inspect.</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'tests' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Verification & Reviewer Findings
                    </h2>
                    <p className="text-xs text-slate-500">
                      Automated esbuild compilation checks, Vitest cases, and security/a11y review.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRerunTests}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-run Suite
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800">
                  {(project.tests ?? []).length === 0 ? (
                    <p className="p-5 text-xs text-slate-500">No test results recorded yet.</p>
                  ) : (
                    (project.tests ?? []).map((tc) => (
                      <div key={tc.id} className="px-4 py-3 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {tc.status === 'passed' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-white">
                              {tc.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 truncate">{tc.file}</p>
                            {tc.error && (
                              <p className="text-xs text-rose-500 mt-1 font-mono">{tc.error}</p>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                          {tc.durationMs}ms
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {(project.reviewFindings ?? []).length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Reviewer (QA) Notes
                    </h3>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800">
                      {(project.reviewFindings ?? []).map((f, i) => (
                        <div key={i} className="p-3.5 text-xs space-y-1">
                          <p className="font-medium text-slate-900 dark:text-white">
                            <span className="uppercase font-mono text-[10px] text-amber-500 mr-2">
                              {f.severity} · {f.category}
                            </span>
                            {f.file}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">{f.message}</p>
                          <p className="text-emerald-600 dark:text-emerald-400">
                            Fix: {f.suggestion}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'versions' && (
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Version Snapshots
                  </h2>
                  <p className="text-xs text-slate-500">
                    Every successful build and self-heal checkpoint is snapshotted for instant rollback.
                  </p>
                </div>

                {project.snapshots.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6">No snapshots saved yet.</p>
                ) : (
                  <div className="space-y-3">
                    {project.snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {snap.label}
                          </p>
                          <p className="text-xs text-slate-500 truncate max-w-lg">{snap.prompt}</p>
                          <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {new Date(snap.timestamp).toLocaleString()} · {snap.files.length} files ·{' '}
                            {snap.tokenUsage.totalTokens.toLocaleString()} tok
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDiffMode(true);
                              setRightTab('code');
                            }}
                            className="rounded-md border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Compare Diff
                          </button>
                          <button
                            type="button"
                            onClick={() => restoreSnapshot(project.id, snap.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3 py-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restore
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Bottom Terminal */}
          {showTerminal && (
            <div className="h-44 shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 flex flex-col">
              <div className="px-3 py-1.5 border-b border-slate-800 flex items-center justify-between text-[11px]">
                <span className="font-mono font-semibold text-slate-400">
                  RUNTIME TERMINAL ({runtimeMode.toUpperCase()})
                </span>
                <button
                  type="button"
                  onClick={clearTerminalLogs}
                  className="text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 font-mono text-[11px] space-y-1 leading-relaxed">
                {terminalLogs.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.includes('[error]') || line.includes(':error]')
                        ? 'text-rose-400'
                        : line.includes('[patcher]')
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* System Prompt & PRD Modal */}
      {showPromptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setShowPromptModal(false)}
        >
          <div
            className="max-w-2xl w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Session Spec & System Prompt
              </h2>
              <button type="button" onClick={() => setShowPromptModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {project.prd && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-2">
                <p className="font-semibold text-slate-900 dark:text-white">
                  PRD: {project.prd.title}
                </p>
                <p className="text-slate-600 dark:text-slate-400">{project.prd.summary}</p>
                <ul className="list-disc pl-4 text-slate-500 space-y-1">
                  {project.prd.features.map((f) => (
                    <li key={f.id}>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {f.name}
                      </span>{' '}
                      — {f.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Coder Agent System Instructions
              </span>
              <textarea
                rows={6}
                value={agentConfigs.coder.systemPrompt}
                onChange={(e) => updateAgentConfig('coder', { systemPrompt: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
        </div>
      )}

      {/* Push to GitHub Modal */}
      {showGithubModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setShowGithubModal(false)}
        >
          <form
            onSubmit={handleGithubPush}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Github className="w-4 h-4" /> Push to GitHub
              </h2>
              <button type="button" onClick={() => setShowGithubModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Creates or updates a private repository in your GitHub account using a one-off Personal Access Token (repo scope). Token is never stored.
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Repository Name</span>
              <input
                required
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                pattern="^[a-zA-Z0-9._-]+$"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                GitHub Personal Access Token
              </span>
              <input
                required
                type="password"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="ghp_..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGithubModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isExportingGh}
                className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
              >
                {isExportingGh ? 'Pushing...' : 'Push Repository'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Deploy to Vercel Modal */}
      {showVercelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setShowVercelModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Rocket className="w-4 h-4 text-emerald-500" /> Deploy to Vercel
              </h2>
              <button type="button" onClick={() => setShowVercelModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Export your project ZIP or push to GitHub, then deploy with one command using the bundled <code className="font-mono">vercel.json</code> configuration:
            </p>
            <pre className="rounded-lg bg-slate-950 text-emerald-400 p-3 font-mono text-xs overflow-x-auto">
              npm install && npx vercel --prod
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  exportProjectAsZip(project);
                  setShowVercelModal(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-4 py-2"
              >
                <Download className="w-3.5 h-3.5" />
                Download Deployable ZIP
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
