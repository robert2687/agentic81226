import { useEffect, useState } from 'react';
import { Bot, RotateCcw, Save } from 'lucide-react';
import { AgentIdSchema, type AgentId } from '../../packages/shared/schemas';
import { useAvailableModels } from '../lib/modelsClient';
import { useStudioStore } from '../store/useStudioStore';

export function AgentsView() {
  const agentConfigs = useStudioStore((s) => s.agentConfigs);
  const updateAgentConfig = useStudioStore((s) => s.updateAgentConfig);
  const resetAgentConfig = useStudioStore((s) => s.resetAgentConfig);
  const addToast = useStudioStore((s) => s.addToast);

  const [selectedId, setSelectedId] = useState<AgentId>('coder');
  const [saving, setSaving] = useState(false);
  const availableModels = useAvailableModels();

  const active = agentConfigs[selectedId];
  const nvidiaModels = (availableModels.nvidia ?? []).map((id) =>
    id.startsWith('nvidia:') ? id : `nvidia:${id}`
  );
  const allOptions = [...availableModels.gemini, ...nvidiaModels];
  if (active && !allOptions.includes(active.model)) {
    allOptions.push(active.model);
  }
  // Keep useEffect referenced cleanly if unused elsewhere
  void useEffect;

  const handleSavePrompt = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/prompts/${selectedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt: active.systemPrompt }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save prompt');
      }
      addToast({
        type: 'success',
        title: `${active.name} updated`,
        message: 'Saved prompt to /packages/shared/prompts.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Save failed',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    resetAgentConfig(selectedId);
    try {
      await fetch(`/api/prompts/${selectedId}/reset`, { method: 'POST' });
    } catch {
      // Local reset already applied
    }
    addToast({ type: 'info', title: `${active.name} reset to default` });
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Agent Configuration
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Customize each LangGraph agent&rsquo;s prompt, Gemini model alias, temperature, and output token budget.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Agent Selector List */}
          <div className="lg:col-span-4 space-y-2">
            {AgentIdSchema.options.map((id) => {
              const cfg = agentConfigs[id];
              const isSelected = selectedId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  className={`w-full text-left rounded-xl border px-4 py-3 transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'border-emerald-500/50 bg-emerald-500/8 dark:bg-emerald-500/12'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Bot className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      {cfg.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{cfg.role}</p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {cfg.model.replace('gemini-', 'g')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Agent Editor Panel */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {active.name}
                </h2>
                <p className="text-xs text-slate-500">{active.role}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePrompt}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Prompt'}
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Model</span>
                <select
                  value={active.model}
                  onChange={(e) => updateAgentConfig(selectedId, { model: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {availableModels.gemini.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  {nvidiaModels.length > 0 && (
                    <optgroup label="NVIDIA NIM">
                      {nvidiaModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {!allOptions.includes('nvidia:nvidia/nemotron-3-ultra-550b-a55b') &&
                    nvidiaModels.length === 0 && (
                      <option value="nvidia:nvidia/nemotron-3-ultra-550b-a55b">
                        nvidia:nvidia/nemotron-3-ultra-550b-a55b (requires NVIDIA_API_KEY)
                      </option>
                    )}
                </select>
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Temperature ({active.temperature.toFixed(1)})
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={active.temperature}
                  onChange={(e) =>
                    updateAgentConfig(selectedId, { temperature: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500 mt-2"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Max Tokens</span>
                <input
                  type="number"
                  min={512}
                  max={65536}
                  step={512}
                  value={active.maxTokens}
                  onChange={(e) =>
                    updateAgentConfig(selectedId, { maxTokens: Number(e.target.value) || 4096 })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                System Prompt (/packages/shared/prompts/{selectedId}.md)
              </span>
              <textarea
                rows={10}
                value={active.systemPrompt}
                onChange={(e) => updateAgentConfig(selectedId, { systemPrompt: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
