import { useRef, useState } from 'react';
import {
  ArrowRight,
  Database,
  FileCode2,
  ImagePlus,
  Layers,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { EXAMPLE_PROMPTS, STUDIO_TEMPLATES } from '../lib/knowledgeBase';
import { executeGenerationRun } from '../lib/runClient';
import { useStudioStore } from '../store/useStudioStore';

const STACK_OPTIONS = ['React 18', 'TypeScript', 'Tailwind CSS', 'Lucide Icons', 'Zod'];

export function HomeView() {
  const createProject = useStudioStore((s) => s.createProject);
  const addToast = useStudioStore((s) => s.addToast);
  const isRunning = useStudioStore((s) => s.isRunning);

  const [prompt, setPrompt] = useState('');
  const [selectedStack, setSelectedStack] = useState<string[]>([
    'React 18',
    'TypeScript',
    'Tailwind CSS',
    'Lucide Icons',
  ]);
  const [planningOnly, setPlanningOnly] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [imageMimeType, setImageMimeType] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleStack = (item: string) => {
    setSelectedStack((prev) =>
      prev.includes(item) ? (prev.length > 1 ? prev.filter((x) => x !== item) : prev) : [...prev, item]
    );
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      addToast({ type: 'warn', title: 'Image too large', message: 'Please upload an image under 4 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setImagePreview(result);
        setImageBase64(result.slice(commaIdx + 1));
        setImageMimeType(file.type || 'image/png');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (customPrompt?: string) => {
    const finalPrompt = (customPrompt ?? prompt).trim();
    if (finalPrompt.length < 3) {
      addToast({
        type: 'warn',
        title: 'Prompt required',
        message: 'Describe the application you want the agents to build.',
      });
      return;
    }

    const titleFromPrompt =
      finalPrompt.split(/[.!?\n]/)[0]?.slice(0, 48).trim() || 'Generated App';
    const project = createProject(titleFromPrompt, finalPrompt, selectedStack);

    await executeGenerationRun({
      projectId: project.id,
      prompt: finalPrompt,
      stack: selectedStack,
      planningOnly,
      refineMode: false,
      imageBase64,
      imageMimeType,
    });
  };

  const templateIcons: Record<string, React.ReactNode> = {
    'web-app': <Layers className="w-4 h-4 text-emerald-500" />,
    'internal-tool': <Wrench className="w-4 h-4 text-sky-500" />,
    'db-dashboard': <Database className="w-4 h-4 text-amber-500" />,
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Hero Headline */}
        <header className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Multi-Agent Software Engineering Workbench
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
            How do you want to start?
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Describe your application or attach a UI screenshot. Orchestrator, Planner, Designer, Architect, Coder, Tester, Reviewer, and Patcher build and verify it live.
          </p>
        </header>

        {/* Template Quick-Start Cards */}
        <section aria-label="Starter templates" className="grid gap-4 md:grid-cols-3">
          {STUDIO_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setPrompt(tpl.prompt);
                setSelectedStack(tpl.stack);
              }}
              className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-emerald-500/50 dark:hover:border-emerald-500/50 p-4 transition-all space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {templateIcons[tpl.id]}
                  {tpl.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500 transition-colors" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                {tpl.description}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-500">
                {tpl.stack.slice(0, 3).join(' · ')}
              </p>
            </button>
          ))}
        </section>

        {/* Primary Prompt Composer */}
        <section
          aria-label="Application prompt composer"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm p-5 space-y-4"
        >
          <div className="space-y-2">
            <label htmlFor="studio-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Application Specification
            </label>
            <textarea
              id="studio-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Create a Joke Generator with a dark theme, category filters, favorites drawer, and copy button..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 resize-y"
            />
          </div>

          {imagePreview && (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 w-fit">
              <img
                src={imagePreview}
                alt="Uploaded UI reference"
                className="w-16 h-12 object-cover rounded border border-slate-300 dark:border-slate-700"
              />
              <div className="text-xs">
                <p className="font-medium text-slate-800 dark:text-slate-200">Reference Screenshot Attached</p>
                <p className="text-slate-500">Planner & Designer will match layout cues</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImagePreview(null);
                  setImageBase64(undefined);
                  setImageMimeType(undefined);
                }}
                aria-label="Remove attached image"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Stack Selection & Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Stack:</span>
              {STACK_OPTIONS.map((tech) => {
                const active = selectedStack.includes(tech);
                return (
                  <button
                    key={tech}
                    type="button"
                    onClick={() => toggleStack(tech)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tech}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Screenshot to App
              </button>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={planningOnly}
                  onChange={(e) => setPlanningOnly(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 accent-emerald-500 w-3.5 h-3.5"
                />
                Planning only
              </label>
            </div>
          </div>

          {/* Action Row & Example Prompts */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Examples:</span>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setPrompt(ex.prompt)}
                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 underline underline-offset-4 decoration-slate-300 dark:decoration-slate-700"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleGenerate()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm px-5 py-2.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              {isRunning ? 'Building...' : planningOnly ? 'Generate PRD Plan' : 'Generate App'}
            </button>
          </div>
        </section>

        {/* Closed-Loop System Notice */}
        <section
          aria-label="Closed-loop self-healing architecture"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 px-4 py-3.5 flex items-start gap-3"
        >
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <p className="font-medium text-slate-900 dark:text-slate-200 flex items-center gap-2">
              <span>Closed-Loop Self-Healing System</span>
              <span className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <FileCode2 className="w-3.5 h-3.5" /> Sandbox confined to /project
              </span>
            </p>
            <p className="leading-relaxed">
              Every build runs through static security review, TypeScript/esbuild verification, and automated Vitest checks. Runtime or build errors trigger the Patcher agent automatically (up to 3 self-healing attempts) before escalating.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
