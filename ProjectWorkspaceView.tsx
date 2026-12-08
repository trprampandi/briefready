import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  FileSearch,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateTime, getReadinessStyle } from '../lib/sampleRequirements.ts';
import type { Project, ProjectAnalysis } from '../types.ts';
import { AnalysisReportView } from './AnalysisReportView.tsx';
import { DocumentUploadPanel } from './DocumentUploadPanel.tsx';

interface ProjectWorkspaceViewProps {
  project: Project;
  initialAnalysisId?: string;
  onBack: () => void;
  onEditProject: (project: Project) => void;
  onProjectUpdated: () => Promise<void>;
}

export function ProjectWorkspaceView({
  project,
  initialAnalysisId,
  onBack,
  onEditProject,
  onProjectUpdated,
}: ProjectWorkspaceViewProps) {
  const [analyses, setAnalyses] = useState<ProjectAnalysis[]>([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(initialAnalysisId ?? null);
  const [loadingAnalyses, setLoadingAnalyses] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [showUploader, setShowUploader] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingAnalyses(true);
    setError(null);
    api
      .getAnalyses(project.id)
      .then((res) => {
        if (!active) return;
        setAnalyses(res.analyses);
        if (initialAnalysisId && res.analyses.some((a) => a.id === initialAnalysisId)) {
          setSelectedAnalysisId(initialAnalysisId);
          setShowUploader(false);
        } else if (res.analyses.length > 0) {
          setSelectedAnalysisId(res.analyses[0].id);
          setShowUploader(false);
        } else {
          setSelectedAnalysisId(null);
          setShowUploader(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load project analyses.');
      })
      .finally(() => {
        if (active) setLoadingAnalyses(false);
      });
    return () => {
      active = false;
    };
  }, [project.id, initialAnalysisId]);

  async function handleAnalyze(payload: { file?: File; rawText?: string; documentName?: string }) {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeDocument(project.id, payload);
      setAnalyses((prev) => [res.analysis, ...prev]);
      setSelectedAnalysisId(res.analysis.id);
      setShowUploader(false);
      await onProjectUpdated();
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleUpdateReview(
    analysisId: string,
    payload: { resolvedItemIds?: string[]; reviewerNotes?: string }
  ) {
    const res = await api.updateAnalysisReview(analysisId, payload);
    setAnalyses((prev) => prev.map((item) => (item.id === analysisId ? res.analysis : item)));
  }

  async function handleDeleteAnalysis(analysisId: string) {
    setDeletingId(analysisId);
    try {
      await api.deleteAnalysis(analysisId);
      const remaining = analyses.filter((item) => item.id !== analysisId);
      setAnalyses(remaining);
      if (selectedAnalysisId === analysisId) {
        setSelectedAnalysisId(remaining[0]?.id ?? null);
        if (remaining.length === 0) setShowUploader(true);
      }
      await onProjectUpdated();
    } finally {
      setDeletingId(null);
    }
  }

  const selectedAnalysis = analyses.find((a) => a.id === selectedAnalysisId) ?? null;

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-700 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Projects</span>
            </button>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                {project.name}
              </h1>
              <span className="text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md px-2 py-0.5">
                {project.status}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span>{project.clientOrTeam || 'Internal Team'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {analyses.length} {analyses.length === 1 ? 'analysis run' : 'analysis runs'}
              </span>
            </div>

            {project.description && (
              <p className="mt-2.5 text-sm text-slate-600 max-w-3xl leading-relaxed">
                {project.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onEditProject(project)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Project</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUploader((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showUploader && analyses.length > 0 ? 'Hide Upload Panel' : 'New Document Analysis'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 no-print">
          {error}
        </div>
      )}

      {/* Upload & Analyze Panel */}
      {(showUploader || analyses.length === 0) && (
        <DocumentUploadPanel
          projectName={project.name}
          analyzing={analyzing}
          onAnalyze={handleAnalyze}
        />
      )}

      {/* Previous Analyses History Selector for this Project */}
      {loadingAnalyses ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : analyses.length > 0 ? (
        <div className="space-y-6">
          <section className="bg-white rounded-xl border border-slate-200 p-4 no-print">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>Project Analysis History ({analyses.length})</span>
              </div>
              <span className="text-xs text-slate-500">
                Select any run to inspect results or export its final report
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {analyses.map((item) => {
                const isSelected = item.id === selectedAnalysis?.id;
                const readiness = getReadinessStyle(item.result.readinessStatus);
                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3 transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'border-blue-500 bg-indigo-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedAnalysisId(item.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.fileName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                        {formatDateTime(item.createdAt)}
                      </p>
                      <p className={`mt-1 text-[11px] font-medium ${readiness.textClass}`}>
                        {readiness.label}
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDeleteAnalysis(item.id)}
                      aria-label={`Delete analysis ${item.fileName}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {selectedAnalysis && (
            <AnalysisReportView
              key={selectedAnalysis.id}
              analysis={selectedAnalysis}
              projectName={project.name}
              onUpdateReview={handleUpdateReview}
            />
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center no-print">
          <FileSearch className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-medium text-slate-900">
            No requirement analyses in this project yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a PDF or TXT specification above (or load the sample PRD) to run your first AI audit.
          </p>
        </div>
      )}
    </div>
  );
}
