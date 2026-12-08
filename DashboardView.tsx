import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FolderPlus,
  Layers,
  Plus,
  Upload,
} from 'lucide-react';
import { formatDateTime, formatShortDate, getReadinessStyle } from '../lib/sampleRequirements.ts';
import type { DashboardSummary, Project, ProjectAnalysis, User } from '../types.ts';

interface DashboardViewProps {
  user: User;
  summary: DashboardSummary | null;
  loading: boolean;
  onNewProject: () => void;
  onQuickCreateSample: () => Promise<void>;
  creatingSample: boolean;
  onOpenProject: (projectId: string, analysisId?: string) => void;
  onNavigateProjects: () => void;
  onNavigateAnalyze: () => void;
  onNavigateHistory: () => void;
}

export function DashboardView({
  user,
  summary,
  loading,
  onNewProject,
  onQuickCreateSample,
  creatingSample,
  onOpenProject,
  onNavigateProjects,
  onNavigateAnalyze,
  onNavigateHistory,
}: DashboardViewProps) {
  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const projects: Project[] = summary?.recentProjects ?? [];
  const analyses: ProjectAnalysis[] = summary?.recentAnalyses ?? [];

  return (
    <div className="space-y-8">
      {/* Welcome & Primary Workflow Strip */}
      <section className="rounded-xl bg-gradient-to-r from-blue-600 via-blue-700 to-violet-700 text-white p-6 sm:p-8 border border-blue-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-violet-200">
              {user.role} Workspace
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
              Welcome back, {user.name.split(' ')[0]}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-blue-100 leading-relaxed">
              Create a project, upload PDF or TXT requirement specifications, and generate an
              AI-verified audit before engineering estimation begins.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-2 rounded-lg bg-white text-blue-700 hover:bg-blue-50 px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap min-h-[42px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create Project</span>
            </button>

            <button
              type="button"
              onClick={onNavigateAnalyze}
              className="inline-flex items-center gap-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap min-h-[42px]"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Analyze Document</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Metrics Strip */}
      <section aria-label="Workspace metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white rounded-xl border border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Active Projects</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {summary?.totalProjects ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Organized workspaces</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Documents Analyzed</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {summary?.totalAnalyses ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">PDF &amp; TXT audits completed</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Confirmed Requirements</p>
          <p className="mt-2 font-display text-2xl font-semibold text-emerald-700 tabular-nums">
            {summary?.totalConfirmed ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Verified across recent audits</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Gaps, Unclear &amp; Conflicts</p>
          <p className="mt-2 font-display text-2xl font-semibold text-violet-700 tabular-nums">
            {summary?.totalGapsAndConflicts ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Items needing stakeholder review</p>
        </div>
      </section>

      {/* Empty State Onboarding OR Recent Projects + Analyses */}
      {projects.length === 0 ? (
        <section className="rounded-xl bg-white border border-slate-200 p-8 sm:p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
            <FolderPlus className="w-6 h-6 text-blue-600" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-slate-900">
            Start your first requirement review
          </h2>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-600 leading-relaxed">
            Create a project workspace to upload product specs, PRDs, or technical briefs in PDF or
            TXT format. You can also load a sample project to preview the workflow right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Project</span>
            </button>
            <button
              type="button"
              disabled={creatingSample}
              onClick={onQuickCreateSample}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 px-5 py-2.5 text-sm font-medium text-indigo-800 transition-colors min-h-[42px]"
            >
              <Layers className="w-4 h-4" />
              <span>{creatingSample ? 'Setting up sample...' : 'Create Sample Project'}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Recent Projects */}
          <section className="xl:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Projects
              </h2>
              <button
                type="button"
                onClick={onNavigateProjects}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {projects.slice(0, 5).map((project) => {
                const readiness = project.latestReadiness
                  ? getReadinessStyle(project.latestReadiness)
                  : null;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => onOpenProject(project.id)}
                    className="w-full text-left px-5 py-4 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {project.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span>{project.clientOrTeam || 'Internal Team'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {project.analysisCount ?? 0} {(project.analysisCount ?? 0) === 1 ? 'analysis' : 'analyses'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatShortDate(project.updatedAt)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {readiness ? (
                        <span className={`text-xs font-medium ${readiness.textClass}`}>
                          {readiness.label}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No audits yet</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Recent Analyses Table */}
          <section className="xl:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Previous Requirement Analyses
              </h2>
              <button
                type="button"
                onClick={onNavigateHistory}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>All analyses</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {analyses.length === 0 ? (
              <div className="p-8 text-center">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  No requirement documents analyzed yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Open a project and upload a PDF or TXT specification to generate your first report.
                </p>
                <button
                  type="button"
                  onClick={onNavigateAnalyze}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Requirement Document</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Document &amp; Project</th>
                      <th className="py-3 px-3 text-right">Confirmed</th>
                      <th className="py-3 px-3 text-right">Unclear</th>
                      <th className="py-3 px-3 text-right">Missing</th>
                      <th className="py-3 px-3 text-right">Conflicts</th>
                      <th className="py-3 px-4">Readiness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {analyses.slice(0, 7).map((item) => {
                      const readiness = getReadinessStyle(item.result.readinessStatus);
                      return (
                        <tr
                          key={item.id}
                          onClick={() => onOpenProject(item.projectId, item.id)}
                          className="hover:bg-indigo-50/35 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900 truncate max-w-[220px]">
                              {item.fileName}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[220px]">
                              {item.projectName} · {formatDateTime(item.createdAt)}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            {item.result.confirmedRequirements.length}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 font-medium">
                            {item.result.ambiguousRequirements.length}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-violet-700 font-medium">
                            {item.result.missingRequirements.length}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700 font-medium">
                            {item.result.conflictingRequirements.length}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${readiness.textClass}`}>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{readiness.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
