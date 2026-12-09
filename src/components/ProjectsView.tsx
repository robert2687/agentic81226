import { useState } from 'react';
import {
  Copy,
  ExternalLink,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function ProjectsView() {
  const projects = useStudioStore((s) => s.projects);
  const openProject = useStudioStore((s) => s.openProject);
  const createProject = useStudioStore((s) => s.createProject);
  const renameProject = useStudioStore((s) => s.renameProject);
  const duplicateProject = useStudioStore((s) => s.duplicateProject);
  const deleteProject = useStudioStore((s) => s.deleteProject);
  const addToast = useStudioStore((s) => s.addToast);

  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? projects.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.stack.some((s) => s.toLowerCase().includes(q))
      )
    : projects;

  const handleNewProject = () => {
    const created = createProject(
      `Workspace ${projects.length + 1}`,
      'Blank Agentic Studio workspace ready for natural-language generation.',
      ['React 18', 'TypeScript', 'Tailwind CSS']
    );
    addToast({ type: 'info', title: 'Project created', message: `Opened "${created.name}".` });
  };

  const statusColor = (status: string) => {
    if (status === 'Live') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'Building') return 'text-amber-600 dark:text-amber-400';
    if (status === 'Error') return 'text-rose-600 dark:text-rose-400';
    return 'text-sky-600 dark:text-sky-400';
  };

  const dotColor = (status: string) => {
    if (status === 'Live') return 'bg-emerald-500';
    if (status === 'Building') return 'bg-amber-500 animate-pulse';
    if (status === 'Error') return 'bg-rose-500';
    return 'bg-sky-500';
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 md:px-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              Projects
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage generated workspaces, inspect version snapshots, or resume active builds.
            </p>
          </div>
          <button
            type="button"
            onClick={handleNewProject}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-4 h-4" />
            New Project
          </button>
        </div>

        {/* Search Input */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name, prompt, or stack..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No projects match your filter.
            </p>
            <p className="text-xs text-slate-500">
              Clear the search query or create a new workspace to begin.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((proj) => {
              const isEditing = editingId === proj.id;
              const isConfirmingDelete = confirmDeleteId === proj.id;

              return (
                <article
                  key={proj.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-4 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            autoFocus
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                renameProject(proj.id, draftName);
                                setEditingId(null);
                              }
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="flex-1 rounded border border-emerald-500 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-sm text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              renameProject(proj.id, draftName);
                              setEditingId(null);
                            }}
                            aria-label="Save name"
                            className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="p-1 text-slate-400 hover:text-slate-200 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {proj.name}
                        </h2>
                      )}

                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${statusColor(
                          proj.status
                        )}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${dotColor(proj.status)}`} />
                        {proj.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>

                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatRelativeTime(proj.updatedAt)} · {proj.files.length} files ·{' '}
                      {proj.snapshots.length} snapshots
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProject(proj.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Session
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(proj.id);
                          setDraftName(proj.name);
                        }}
                        title="Rename project"
                        aria-label={`Rename ${proj.name}`}
                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          duplicateProject(proj.id);
                          addToast({ type: 'info', title: 'Project duplicated' });
                        }}
                        title="Duplicate project"
                        aria-label={`Duplicate ${proj.name}`}
                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteProject(proj.id);
                            setConfirmDeleteId(null);
                            addToast({ type: 'warn', title: 'Project deleted' });
                          }}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-rose-500 text-white hover:bg-rose-400"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.id)}
                          title="Delete project"
                          aria-label={`Delete ${proj.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
