import { useEffect, useState } from 'react';
import { ActiveSessionView } from './components/ActiveSessionView';
import { AgentsView } from './components/AgentsView';
import { BrowserCompatibilityBanner } from './components/BrowserCompatibilityBanner';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { ProjectsView } from './components/ProjectsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TemplatesView } from './components/TemplatesView';
import { ToastProvider } from './components/ToastProvider';
import { useStudioStore } from './store/useStudioStore';

export default function App() {
  const activeView = useStudioStore((s) => s.activeView);
  const theme = useStudioStore((s) => s.theme);
  const syncPromptsFromServer = useStudioStore((s) => s.syncPromptsFromServer);
  const [commandOpen, setCommandOpen] = useState(false);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Sync editable markdown prompts from server on mount
  useEffect(() => {
    syncPromptsFromServer();
  }, [syncPromptsFromServer]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <ErrorBoundary>
      <div className="h-screen w-screen overflow-hidden flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Sidebar onOpenCommandPalette={() => setCommandOpen(true)} />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <BrowserCompatibilityBanner />

          {activeView === 'home' && <HomeView />}
          {activeView === 'projects' && <ProjectsView />}
          {activeView === 'session' && <ActiveSessionView />}
          {activeView === 'templates' && <TemplatesView />}
          {activeView === 'kb' && <KnowledgeBaseView />}
          {activeView === 'agents' && <AgentsView />}
          {activeView === 'settings' && <SettingsView />}
        </main>

        <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
        <ToastProvider />
      </div>
    </ErrorBoundary>
  );
}
