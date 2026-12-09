import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  FolderKanban,
  Home,
  LayoutTemplate,
  Search,
  Settings,
  Sun,
  Moon,
  Terminal,
  X,
} from 'lucide-react';
import { useStudioStore, type StudioView } from '../store/useStudioStore';

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const setActiveView = useStudioStore((s) => s.setActiveView);
  const openProject = useStudioStore((s) => s.openProject);
  const projects = useStudioStore((s) => s.projects);
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const navActions: Array<{
    id: string;
    label: string;
    category: string;
    icon: React.ReactNode;
    run: () => void;
  }> = [
    { id: 'nav-home', label: 'Go to Home Builder', category: 'Navigation', icon: <Home className="w-4 h-4" />, run: () => setActiveView('home') },
    { id: 'nav-projects', label: 'Go to Projects', category: 'Navigation', icon: <FolderKanban className="w-4 h-4" />, run: () => setActiveView('projects') },
    { id: 'nav-session', label: 'Open Active Session', category: 'Navigation', icon: <Terminal className="w-4 h-4" />, run: () => setActiveView('session') },
    { id: 'nav-templates', label: 'Browse Templates', category: 'Navigation', icon: <LayoutTemplate className="w-4 h-4" />, run: () => setActiveView('templates') },
    { id: 'nav-kb', label: 'Search Knowledge Base', category: 'Navigation', icon: <BookOpen className="w-4 h-4" />, run: () => setActiveView('kb') },
    { id: 'nav-agents', label: 'Configure Agent Prompts & Models', category: 'Navigation', icon: <Bot className="w-4 h-4" />, run: () => setActiveView('agents') },
    { id: 'nav-settings', label: 'Open Settings & Budgets', category: 'Navigation', icon: <Settings className="w-4 h-4" />, run: () => setActiveView('settings') },
    {
      id: 'toggle-theme',
      label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
      category: 'Appearance',
      icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
      run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    },
    ...projects.map((p) => ({
      id: `proj-${p.id}`,
      label: `Open Project: ${p.name}`,
      category: 'Projects',
      icon: <FolderKanban className="w-4 h-4" />,
      run: () => openProject(p.id),
    })),
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? navActions.filter(
        (item) =>
          item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
      )
    : navActions;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-slate-950/60 backdrop-blur-xs px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Jump to view, project, or studio command..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-slate-500">
              No matching commands found.
            </li>
          ) : (
            filtered.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-left text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <span className="text-slate-500 dark:text-slate-400">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <span className="text-xs text-slate-400">{item.category}</span>
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Enter to execute</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
