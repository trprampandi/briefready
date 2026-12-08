import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  History,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateTime, getReadinessStyle } from '../lib/sampleRequirements.ts';
import type { ProjectAnalysis, ReadinessStatus } from '../types.ts';

interface PreviousAnalysesViewProps {
  onOpenAnalysis: (projectId: string, analysisId: string) => void;
  onAnalysisDeleted: () => Promise<void>;
}

export function PreviousAnalysesView({
  onOpenAnalysis,
  onAnalysisDeleted,
}: PreviousAnalysesViewProps) {
  const [analyses, setAnalyses] = useState<ProjectAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [readinessFilter, setReadinessFilter] = useState<'All' | ReadinessStatus>('All');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAnalyses()
      .then((res) => {
        if (active) setAnalyses(res.analyses);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyses.filter((item) => {
      const matchesReadiness =
        readinessFilter === 'All' || item.result.readinessStatus === readinessFilter;
      const matchesSearch =
        !q ||
        item.fileName.toLowerCase().includes(q) ||
        item.result.documentTitle.toLowerCase().includes(q) ||
        (item.projectName ?? '').toLowerCase().includes(q);
      return matchesReadiness && matchesSearch;
    });
  }, [analyses, searchQuery, readinessFilter]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await api.deleteAnalysis(id);
      setAnalyses((prev) => prev.filter((item) => item.id !== id));
      await onAnalysisDeleted();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
          Previous Analyses
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse and revisit every historical requirement audit and final report across your projects.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by document title, file name, or project..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
          {(['All', 'Ready for Development', 'Needs Clarification', 'Critical Gaps Found'] as const).map(
            (status) => (
              <button
                key={status}
                type="button"
                onClick={() => setReadinessFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  readinessFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            )
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <History className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {analyses.length === 0 ? 'No requirement analyses yet' : 'No matching analyses found'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {analyses.length === 0
              ? 'Analyze a PDF or TXT specification inside any project to see your history here.'
              : 'Try clearing your search input or changing the readiness filter.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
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
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const readiness = getReadinessStyle(item.result.readinessStatus);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenAnalysis(item.projectId, item.id)}
                          className="text-left group"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                            {item.result.documentTitle}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.projectName || 'Project'} · {item.fileName} · {formatDateTime(item.createdAt)}
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {item.result.confirmedRequirements.length}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-amber-700 font-medium">
                        {item.result.ambiguousRequirements.length}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-violet-700 font-medium">
                        {item.result.missingRequirements.length}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-rose-700 font-medium">
                        {item.result.conflictingRequirements.length}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${readiness.textClass}`}>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{readiness.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenAnalysis(item.projectId, item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-blue-700 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <span>View Report</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Delete ${item.fileName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
