import { useMemo, useState } from 'react';
import {
  ArrowRight,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatShortDate, getReadinessStyle } from '../lib/sampleRequirements.ts';
import type { Project } from '../types.ts';

interface ProjectsViewProps {
  projects: Project[];
  loading: boolean;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onOpenProject: (projectId: string) => void;
}

export function ProjectsView({
  projects,
  loading,
  onNewProject,
  onEditProject,
  onDeleteProject,
  onOpenProject,
}: ProjectsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | Project['status']>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesStatus = statusFilter === 'All' || p.status === statusFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.clientOrTeam.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [projects, searchQuery, statusFilter]);

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    try {
      await onDeleteProject(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
            Projects
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize software initiatives, upload specifications, and review analysis history.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Create Project</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name, team, or scope..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
          {(['All', 'Active', 'In Review', 'Ready'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      {loading && projects.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <FolderKanban className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {projects.length === 0 ? 'No projects created yet' : 'No projects match your filters'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {projects.length === 0
              ? 'Create your first project to upload and analyze requirement documents.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onNewProject}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((project) => {
            const readiness = project.latestReadiness
              ? getReadinessStyle(project.latestReadiness)
              : null;
            const isDeleting = confirmDeleteId === project.id;

            return (
              <article
                key={project.id}
                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between hover:border-blue-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.id)}
                      className="text-left min-w-0 group"
                    >
                      <h2 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                        {project.name}
                      </h2>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditProject(project)}
                        aria-label={`Edit ${project.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(isDeleting ? null : project.id)}
                        aria-label={`Delete ${project.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span>{project.clientOrTeam || 'Internal Team'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Status: {project.status}</span>
                  </div>

                  <p className="mt-3 text-sm text-slate-600 line-clamp-2 min-h-[40px]">
                    {project.description || 'No project scope description provided.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  {isDeleting ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-rose-700">
                        Delete project &amp; audits?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md border border-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === project.id}
                          onClick={() => handleConfirmDelete(project.id)}
                          className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md"
                        >
                          {deletingId === project.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-medium text-slate-700">
                          {project.analysisCount ?? 0}
                        </span>{' '}
                        {(project.analysisCount ?? 0) === 1 ? 'analysis' : 'analyses'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{formatShortDate(project.updatedAt)}</span>
                        {readiness && (
                          <div className={`mt-0.5 font-medium ${readiness.textClass}`}>
                            {readiness.label}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-blue-700 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
