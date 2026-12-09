import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { detectCompatibility } from '../lib/compatGuard';
import { useStudioStore } from '../store/useStudioStore';

export function BrowserCompatibilityBanner() {
  const runtimeMode = useStudioStore((s) => s.runtimeMode);
  const setRuntimeMode = useStudioStore((s) => s.setRuntimeMode);
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const report = detectCompatibility();

  if (report.webContainerSupported || dismissed) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Browser Compatibility Notice"
      className="border-b border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="text-xs font-medium">
            Browser Compatibility Issue ({report.browserName}) · Cross-Origin Isolation inactive — running in{' '}
            <span className="font-semibold">
              {runtimeMode === 'code-only' ? 'Code-Only Mode' : 'Sandboxed Runtime Mode'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-200 hover:underline px-2 py-1"
          >
            Details
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 text-xs font-medium hover:bg-white dark:hover:bg-slate-900 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-xs text-amber-700 dark:text-amber-300 hover:underline px-1.5 py-1"
          >
            Dismiss
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-amber-500/20 grid gap-3 md:grid-cols-2 text-xs">
          <div className="space-y-1.5">
            <p className="font-semibold text-amber-900 dark:text-amber-100">Critical Issues</p>
            <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-200">
              {report.criticalIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
            {report.warnings.length > 0 && (
              <>
                <p className="font-semibold text-amber-900 dark:text-amber-100 pt-1">Environment Warnings</p>
                <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-200">
                  {report.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-amber-900 dark:text-amber-100">Resolution & Fallback Modes</p>
            <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
              Try a hard refresh (<kbd className="font-mono px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">Ctrl+Shift+R</kbd> or{' '}
              <kbd className="font-mono px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">Cmd+Shift+R</kbd>) in a top-level{' '}
              <a
                href="https://www.google.com/chrome/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline inline-flex items-center gap-0.5 font-medium"
              >
                Chrome / Edge
                <ExternalLink className="w-3 h-3" />
              </a>{' '}
              window for native WebContainer Node.js execution, or continue seamlessly below:
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRuntimeMode('sandbox')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium border transition-colors ${
                  runtimeMode !== 'code-only'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white/70 dark:bg-slate-900/70 border-amber-500/40'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Sandboxed Preview Mode
              </button>
              <button
                type="button"
                onClick={() => setRuntimeMode('code-only')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium border transition-colors ${
                  runtimeMode === 'code-only'
                    ? 'bg-slate-800 text-white border-slate-700'
                    : 'bg-white/70 dark:bg-slate-900/70 border-amber-500/40'
                }`}
              >
                Switch to Code-Only Mode
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
