import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Shield } from 'lucide-react';
import { useStudioStore, type RuntimeMode } from '../store/useStudioStore';

interface HealthStatus {
  status: string;
  geminiConfigured: boolean;
  nvidiaConfigured?: boolean;
  llmProvider: string;
  defaultModel: string;
  tracingEnabled: boolean;
}

export function SettingsView() {
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);
  const language = useStudioStore((s) => s.language);
  const setLanguage = useStudioStore((s) => s.setLanguage);
  const runtimeMode = useStudioStore((s) => s.runtimeMode);
  const setRuntimeMode = useStudioStore((s) => s.setRuntimeMode);
  const budget = useStudioStore((s) => s.budget);
  const setBudget = useStudioStore((s) => s.setBudget);
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);

  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d as HealthStatus))
      .catch(() => {});
  }, []);

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const auditLogs = activeProject?.auditLogs ?? [];

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Settings & Guardrails
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage server-side provider status, run budgets, runtime preferences, and security audit logs.
          </p>
        </div>

        {/* Server-side API Key & Provider Status (Read-only per security policy) */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              Server-Side Credentials
            </h2>
            <div className="flex items-center gap-4">
              {health?.geminiConfigured ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  GEMINI_API_KEY Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Gemini Unset
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  health?.nvidiaConfigured
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                {health?.nvidiaConfigured && <CheckCircle2 className="w-3.5 h-3.5" />}
                NVIDIA_API_KEY {health?.nvidiaConfigured ? 'Active' : 'Optional'}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            LLM API keys are managed strictly on the server via environment secrets (Settings &gt; Secrets in AI Studio or <code className="font-mono">.env</code>) and are never exposed or entered in browser forms.
          </p>
          {health && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500">Provider</p>
                <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                  {health.llmProvider}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500">Default Model</p>
                <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                  {health.defaultModel}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500">LangSmith Tracing</p>
                <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                  {health.tracingEnabled ? 'Enabled' : 'Disabled'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500">Sandbox Policy</p>
                <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                  /project only
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Per-Run Budgets */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Run Budgets & Loop Limits
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Max Tokens / Run</span>
              <input
                type="number"
                min={4000}
                max={500000}
                step={4000}
                value={budget.maxTokens}
                onChange={(e) =>
                  setBudget({ ...budget, maxTokens: Number(e.target.value) || 120000 })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Max Time (sec)</span>
              <input
                type="number"
                min={30}
                max={600}
                step={15}
                value={Math.round(budget.maxWallClockMs / 1000)}
                onChange={(e) =>
                  setBudget({ ...budget, maxWallClockMs: (Number(e.target.value) || 180) * 1000 })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Patch Retries</span>
              <input
                type="number"
                min={1}
                max={3}
                value={budget.maxPatchIterations}
                onChange={(e) =>
                  setBudget({
                    ...budget,
                    maxPatchIterations: Math.min(3, Math.max(1, Number(e.target.value) || 3)),
                  })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Review Fix Loops</span>
              <input
                type="number"
                min={0}
                max={2}
                value={budget.maxReviewLoops}
                onChange={(e) =>
                  setBudget({
                    ...budget,
                    maxReviewLoops: Math.min(2, Math.max(0, Number(e.target.value) || 2)),
                  })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>
        </section>

        {/* Preferences */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Workspace Preferences
          </h2>
          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Theme</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="dark">Dark (IDE Default)</option>
                <option value="light">Light</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'es' | 'de' | 'ja')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="en">English (US)</option>
                <option value="es">Español</option>
                <option value="de">Deutsch</option>
                <option value="ja">日本語</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Runtime Engine</span>
              <select
                value={runtimeMode}
                onChange={(e) => setRuntimeMode(e.target.value as RuntimeMode)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="auto">Auto (WebContainer / Sandbox fallback)</option>
                <option value="sandbox">Sandboxed Runtime</option>
                <option value="webcontainer">Native WebContainer Only</option>
                <option value="code-only">Code-Only Mode</option>
              </select>
            </label>
          </div>
        </section>

        {/* Security Audit Log */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Agent Audit Log {activeProject ? `(${activeProject.name})` : ''}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{auditLogs.length} entries</span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No audit events recorded yet.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {auditLogs
                .slice()
                .reverse()
                .map((entry) => (
                  <div key={entry.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="uppercase font-mono text-[10px] text-emerald-600 dark:text-emerald-400 mr-2">
                          {entry.agent}
                        </span>
                        {entry.action}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 truncate">{entry.detail}</p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
