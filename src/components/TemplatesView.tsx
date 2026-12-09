import { ArrowRight, Database, Layers, Sparkles, Wrench } from 'lucide-react';
import { EXAMPLE_PROMPTS, STUDIO_TEMPLATES } from '../lib/knowledgeBase';
import { executeGenerationRun } from '../lib/runClient';
import { useStudioStore } from '../store/useStudioStore';

export function TemplatesView() {
  const createProject = useStudioStore((s) => s.createProject);
  const isRunning = useStudioStore((s) => s.isRunning);

  const iconFor = (id: string) => {
    if (id === 'web-app') return <Layers className="w-5 h-5 text-emerald-500" />;
    if (id === 'internal-tool') return <Wrench className="w-5 h-5 text-sky-500" />;
    return <Database className="w-5 h-5 text-amber-500" />;
  };

  const launchTemplate = async (title: string, prompt: string, stack: string[]) => {
    const project = createProject(title, prompt, stack);
    await executeGenerationRun({
      projectId: project.id,
      prompt,
      stack,
      planningOnly: false,
      refineMode: false,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Templates & Blueprints
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Launch a curated multi-agent starter prompt or adapt a tested blueprint.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {STUDIO_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  {iconFor(tpl.id)}
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {tpl.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tpl.description}
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  {tpl.stack.join(' · ')}
                </p>
                <p className="text-xs italic text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  &ldquo;{tpl.prompt}&rdquo;
                </p>
              </div>

              <button
                type="button"
                disabled={isRunning}
                onClick={() => launchTemplate(tpl.title, tpl.prompt, tpl.stack)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs px-4 py-2.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate from Template
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Quick Verification Prompts
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                disabled={isRunning}
                onClick={() =>
                  launchTemplate(ex.label, ex.prompt, ['React 18', 'TypeScript', 'Tailwind CSS'])
                }
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-emerald-500/50 p-4 space-y-1.5 transition-colors"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-white">{ex.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{ex.prompt}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
