import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_AGENT_CONFIGS } from '../../packages/shared/prompts';
import type {
  AgentConfig,
  AgentEvent,
  AgentId,
  AgentStatus,
  AuditLogEntry,
  BudgetConfig,
  Project,
  ProjectSnapshot,
  TestCase,
  TokenUsage,
  VirtualFile,
} from '../../packages/shared/schemas';

export type StudioView =
  | 'home'
  | 'projects'
  | 'session'
  | 'templates'
  | 'kb'
  | 'agents'
  | 'settings';

export type RuntimeMode = 'auto' | 'webcontainer' | 'sandbox' | 'code-only';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warn' | 'error';
  title: string;
  message?: string;
}

const STARTER_APP_TSX = `import { useState } from 'react';
import { CheckCircle2, Clock, Filter, Plus, Sparkles } from 'lucide-react';

interface TaskItem {
  id: string;
  title: string;
  owner: string;
  priority: 'high' | 'medium' | 'low';
  done: boolean;
}

const INITIAL_TASKS: TaskItem[] = [
  { id: '1', title: 'Audit webhook signature verification', owner: 'Maya', priority: 'high', done: false },
  { id: '2', title: 'Add keyboard focus ring to triage table', owner: 'Devon', priority: 'medium', done: true },
  { id: '3', title: 'Export weekly SLA uptime digest', owner: 'Alex', priority: 'low', done: false },
];

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const [draft, setDraft] = useState('');

  const filtered = tasks.filter((t) => {
    if (filter === 'open') return !t.done;
    if (filter === 'done') return t.done;
    return true;
  });

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setTasks((prev) => [
      { id: String(Date.now()), title: draft.trim(), owner: 'You', priority: 'medium', done: false },
      ...prev,
    ]);
    setDraft('');
  };

  const toggleTask = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <h1 className="text-xl font-semibold tracking-tight">Ops Triage Sandbox</h1>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {tasks.filter((t) => !t.done).length} open / {tasks.length} total
          </span>
        </header>

        <form onSubmit={addTask} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add operational action item..."
            className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-medium text-sm px-4 py-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
        </form>

        <div className="flex items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          {(['all', 'open', 'done'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={
                filter === tab
                  ? 'px-3 py-1.5 rounded-md bg-slate-800 text-white font-medium capitalize'
                  : 'px-3 py-1.5 rounded-md text-slate-400 hover:text-slate-200 capitalize'
              }
            >
              {tab}
            </button>
          ))}
        </div>

        <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-900/60">
          {filtered.map((task) => (
            <li key={task.id} className="flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={() => toggleTask(task.id)}
                className="flex items-center gap-3 text-left flex-1"
              >
                {task.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className={task.done ? 'line-through text-slate-500 text-sm' : 'text-sm text-slate-100'}>
                  {task.title}
                </span>
              </button>
              <span className="text-xs text-slate-400">
                {task.owner} · {task.priority}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
`;

const STARTER_PACKAGE_JSON = `{
  "name": "ops-triage-sandbox",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run"
  },
  "dependencies": {
    "lucide-react": "^0.546.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  }
}
`;

function createInitialStarterProject(): Project {
  const now = new Date().toISOString();
  const initialFiles: VirtualFile[] = [
    { path: '/project/src/App.tsx', content: STARTER_APP_TSX, language: 'typescript' },
    { path: '/project/package.json', content: STARTER_PACKAGE_JSON, language: 'json' },
  ];

  return {
    id: 'starter-ops-triage',
    name: 'Ops Triage Sandbox',
    description: 'Interactive reference workspace ready for live preview, refinement, and self-healing tests.',
    status: 'Ready',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
    createdAt: now,
    updatedAt: now,
    files: initialFiles,
    snapshots: [
      {
        id: 'snap-initial-1',
        label: 'v1.0 Initial Reference',
        timestamp: now,
        prompt: 'Starter operational triage workspace',
        files: initialFiles,
        tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 },
      },
    ],
    tests: [
      {
        id: 'starter-compile',
        name: 'App.tsx compiles and exports default React component',
        file: '/project/src/App.tsx',
        status: 'passed',
        durationMs: 14,
      },
    ],
    reviewFindings: [],
    auditLogs: [
      {
        id: 'audit-starter',
        runId: 'init',
        timestamp: now,
        agent: 'orchestrator',
        action: 'project_initialized',
        detail: 'Loaded starter reference workspace',
        filesTouched: ['/project/src/App.tsx'],
      },
    ],
  };
}

const INITIAL_AGENT_STATUSES: Record<AgentId, AgentStatus> = {
  orchestrator: 'idle',
  planner: 'idle',
  designer: 'idle',
  architect: 'idle',
  coder: 'idle',
  tester: 'idle',
  reviewer: 'idle',
  patcher: 'idle',
};

interface StudioState {
  activeView: StudioView;
  sidebarCollapsed: boolean;
  theme: 'dark' | 'light';
  language: 'en' | 'es' | 'de' | 'ja';
  runtimeMode: RuntimeMode;
  projects: Project[];
  activeProjectId: string | null;
  agentConfigs: Record<AgentId, AgentConfig>;
  budget: BudgetConfig;
  events: AgentEvent[];
  terminalLogs: string[];
  isRunning: boolean;
  isPatching: boolean;
  patchIteration: number;
  currentRunId: string | null;
  tokenUsage: TokenUsage;
  agentStatuses: Record<AgentId, AgentStatus>;
  toasts: ToastItem[];

  setActiveView: (view: StudioView) => void;
  toggleSidebar: () => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setLanguage: (lang: 'en' | 'es' | 'de' | 'ja') => void;
  setRuntimeMode: (mode: RuntimeMode) => void;
  setBudget: (budget: BudgetConfig) => void;

  createProject: (name: string, description: string, stack: string[]) => Project;
  openProject: (projectId: string) => void;
  renameProject: (projectId: string, name: string) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  updateProjectData: (projectId: string, patch: Partial<Project>) => void;
  updateProjectFile: (projectId: string, path: string, content: string) => void;
  restoreSnapshot: (projectId: string, snapshotId: string) => void;

  updateAgentConfig: (agentId: AgentId, patch: Partial<AgentConfig>) => void;
  resetAgentConfig: (agentId: AgentId) => void;
  syncPromptsFromServer: () => Promise<void>;

  addEvent: (event: AgentEvent) => void;
  clearEvents: () => void;
  addAuditEntry: (projectId: string, entry: AuditLogEntry) => void;
  addTerminalLog: (line: string) => void;
  clearTerminalLogs: () => void;

  setRunState: (patch: {
    isRunning?: boolean;
    isPatching?: boolean;
    patchIteration?: number;
    currentRunId?: string | null;
    tokenUsage?: TokenUsage;
  }) => void;
  setAgentStatus: (agent: AgentId, status: AgentStatus) => void;
  resetAgentStatuses: () => void;

  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useStudioStore = create<StudioState>()(
  persist(
    (set, get) => ({
      activeView: 'home',
      sidebarCollapsed: false,
      theme: 'dark',
      language: 'en',
      runtimeMode: 'auto',
      projects: [createInitialStarterProject()],
      activeProjectId: 'starter-ops-triage',
      agentConfigs: DEFAULT_AGENT_CONFIGS,
      budget: {
        maxTokens: 120000,
        maxWallClockMs: 180000,
        maxPatchIterations: 3,
        maxReviewLoops: 2,
      },
      events: [],
      terminalLogs: ['[studio] Agentic Studio initialized. Ready to build.'],
      isRunning: false,
      isPatching: false,
      patchIteration: 0,
      currentRunId: null,
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 },
      agentStatuses: { ...INITIAL_AGENT_STATUSES },
      toasts: [],

      setActiveView: (activeView) => set({ activeView }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setRuntimeMode: (runtimeMode) => set({ runtimeMode }),
      setBudget: (budget) => set({ budget }),

      createProject: (name, description, stack) => {
        const now = new Date().toISOString();
        const project: Project = {
          id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: name.slice(0, 120) || 'Untitled App',
          description,
          status: 'Building',
          stack,
          createdAt: now,
          updatedAt: now,
          files: [],
          snapshots: [],
          tests: [],
          reviewFindings: [],
          auditLogs: [],
        };
        set((s) => ({
          projects: [project, ...s.projects],
          activeProjectId: project.id,
          activeView: 'session',
        }));
        return project;
      },

      openProject: (projectId) => {
        set({ activeProjectId: projectId, activeView: 'session' });
      },

      renameProject: (projectId, name) => {
        const trimmed = name.trim().slice(0, 120);
        if (!trimmed) return;
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p
          ),
        }));
      },

      duplicateProject: (projectId) => {
        const src = get().projects.find((p) => p.id === projectId);
        if (!src) return;
        const now = new Date().toISOString();
        const copy: Project = {
          ...src,
          id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `${src.name} (Copy)`,
          createdAt: now,
          updatedAt: now,
          files: src.files.map((f) => ({ ...f })),
          snapshots: src.snapshots.map((sn) => ({ ...sn })),
        };
        set((s) => ({ projects: [copy, ...s.projects] }));
      },

      deleteProject: (projectId) => {
        set((s) => {
          const remaining = s.projects.filter((p) => p.id !== projectId);
          const nextActive =
            s.activeProjectId === projectId ? (remaining[0]?.id ?? null) : s.activeProjectId;
          return {
            projects: remaining,
            activeProjectId: nextActive,
            activeView: nextActive ? s.activeView : 'home',
          };
        });
      },

      updateProjectData: (projectId, patch) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
          ),
        }));
      },

      updateProjectFile: (projectId, filePath, content) => {
        set((s) => ({
          projects: s.projects.map((p) => {
            if (p.id !== projectId) return p;
            const exists = p.files.some((f) => f.path === filePath);
            const nextFiles = exists
              ? p.files.map((f) => (f.path === filePath ? { ...f, content } : f))
              : [...p.files, { path: filePath, content }];
            return { ...p, files: nextFiles, updatedAt: new Date().toISOString() };
          }),
        }));
      },

      restoreSnapshot: (projectId, snapshotId) => {
        const proj = get().projects.find((p) => p.id === projectId);
        const snap = proj?.snapshots.find((sn: ProjectSnapshot) => sn.id === snapshotId);
        if (!proj || !snap) return;
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  files: snap.files.map((f) => ({ ...f })),
                  prd: snap.prd ?? p.prd,
                  status: 'Ready',
                  updatedAt: new Date().toISOString(),
                }
              : p
          ),
        }));
        get().addToast({
          type: 'success',
          title: 'Snapshot restored',
          message: `Rolled back to "${snap.label}".`,
        });
      },

      updateAgentConfig: (agentId, patch) => {
        set((s) => ({
          agentConfigs: {
            ...s.agentConfigs,
            [agentId]: {
              ...s.agentConfigs[agentId],
              ...patch,
            },
          },
        }));
      },

      resetAgentConfig: (agentId) => {
        set((s) => ({
          agentConfigs: {
            ...s.agentConfigs,
            [agentId]: DEFAULT_AGENT_CONFIGS[agentId],
          },
        }));
      },

      syncPromptsFromServer: async () => {
        try {
          const res = await fetch('/api/prompts');
          if (!res.ok) return;
          const data = (await res.json()) as { prompts?: Partial<Record<AgentId, string>> };
          const prompts = data.prompts;
          if (!prompts) return;
          set((s) => {
            const next = { ...s.agentConfigs };
            for (const [id, prompt] of Object.entries(prompts)) {
              const agentId = id as AgentId;
              if (next[agentId] && typeof prompt === 'string') {
                next[agentId] = { ...next[agentId], systemPrompt: prompt };
              }
            }
            return { agentConfigs: next };
          });
        } catch {
          // Non-fatal offline fallback
        }
      },

      addEvent: (event) => {
        set((s) => ({
          events: [...s.events.slice(-249), event],
          agentStatuses: {
            ...s.agentStatuses,
            [event.agent]: event.status,
          },
        }));
      },

      clearEvents: () => set({ events: [] }),

      addAuditEntry: (projectId, entry) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId ? { ...p, auditLogs: [...p.auditLogs.slice(-199), entry] } : p
          ),
        }));
      },

      addTerminalLog: (line) => {
        set((s) => ({
          terminalLogs: [...s.terminalLogs.slice(-299), line],
        }));
      },

      clearTerminalLogs: () => set({ terminalLogs: [] }),

      setRunState: (patch) => set((s) => ({ ...s, ...patch })),

      setAgentStatus: (agent, status) =>
        set((s) => ({
          agentStatuses: { ...s.agentStatuses, [agent]: status },
        })),

      resetAgentStatuses: () => set({ agentStatuses: { ...INITIAL_AGENT_STATUSES } }),

      addToast: (toast) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
        setTimeout(() => {
          get().dismissToast(id);
        }, 4500);
      },

      dismissToast: (id) => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      },
    }),
    {
      name: 'agentic-studio-storage-v1',
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme,
        language: state.language,
        runtimeMode: state.runtimeMode,
        projects: state.projects,
        activeProjectId: state.activeProjectId,
        agentConfigs: state.agentConfigs,
        budget: state.budget,
      }),
    }
  )
);
