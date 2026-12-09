import {
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Command,
  Cpu,
  FolderKanban,
  Home,
  LayoutTemplate,
  Moon,
  Settings,
  Sun,
  Terminal,
} from 'lucide-react';
import { useStudioStore, type StudioView } from '../store/useStudioStore';

interface NavItem {
  id: StudioView;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-4 h-4 shrink-0" /> },
  { id: 'projects', label: 'Projects', icon: <FolderKanban className="w-4 h-4 shrink-0" /> },
  { id: 'session', label: 'Active Session', icon: <Terminal className="w-4 h-4 shrink-0" /> },
  { id: 'templates', label: 'Templates', icon: <LayoutTemplate className="w-4 h-4 shrink-0" /> },
  { id: 'kb', label: 'Knowledge Base', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
  { id: 'agents', label: 'Agents', icon: <Bot className="w-4 h-4 shrink-0" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
];

export function Sidebar({ onOpenCommandPalette }: { onOpenCommandPalette: () => void }) {
  const activeView = useStudioStore((s) => s.activeView);
  const setActiveView = useStudioStore((s) => s.setActiveView);
  const collapsed = useStudioStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useStudioStore((s) => s.toggleSidebar);
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);
  const isRunning = useStudioStore((s) => s.isRunning);
  const isPatching = useStudioStore((s) => s.isPatching);

  return (
    <aside
      aria-label="Primary studio navigation"
      className={`${
        collapsed ? 'w-16' : 'w-60'
      } shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-slate-950 flex flex-col transition-all duration-200 select-none`}
    >
      {/* Brand Header */}
      <div className="h-14 px-3.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                Agentic Studio
              </p>
              <p className="text-[10px] font-semibold tracking-widest uppercase text-emerald-600 dark:text-emerald-400">
                PRO EDITION
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/70 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Quick Command Trigger */}
      <div className="px-2.5 pt-3 pb-1">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl/Cmd + K)"
          className={`w-full flex items-center ${
            collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
          } py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 transition-colors`}
        >
          <span className="flex items-center gap-2">
            <Command className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Quick Jump</span>}
          </span>
          {!collapsed && (
            <kbd className="font-mono text-[10px] text-slate-400">⌘K</kbd>
          )}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          const showLiveIndicator = item.id === 'session' && (isRunning || isPatching);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-0' : 'justify-between px-3'
              } py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {item.icon}
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && showLiveIndicator && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Theme & Status */}
      <div className="p-2.5 border-t border-slate-200 dark:border-slate-800/90 space-y-1">
        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle color theme"
          className={`w-full flex items-center ${
            collapsed ? 'justify-center' : 'justify-between px-3'
          } py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/50 transition-colors`}
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            {!collapsed && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
          </span>
        </button>
      </div>
    </aside>
  );
}
