import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  HelpCircle,
  Printer,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  formatDateTime,
  formatFileSize,
  generateMarkdownReport,
  getReadinessStyle,
} from '../lib/sampleRequirements.ts';
import type { ProjectAnalysis } from '../types.ts';

type SectionTab = 'all' | 'confirmed' | 'ambiguous' | 'missing' | 'conflicting' | 'report';

interface AnalysisReportViewProps {
  analysis: ProjectAnalysis;
  projectName?: string;
  onUpdateReview: (
    analysisId: string,
    payload: { resolvedItemIds?: string[]; reviewerNotes?: string }
  ) => Promise<void>;
}

export function AnalysisReportView({
  analysis,
  projectName,
  onUpdateReview,
}: AnalysisReportViewProps) {
  const [activeTab, setActiveTab] = useState<SectionTab>('all');
  const [showSource, setShowSource] = useState(false);
  const [notesDraft, setNotesDraft] = useState(analysis.reviewerNotes);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedMsg, setNotesSavedMsg] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const { result } = analysis;
  const resolvedSet = new Set(analysis.resolvedItemIds);
  const readiness = getReadinessStyle(result.readinessStatus);

  async function toggleResolved(itemId: string) {
    setTogglingId(itemId);
    try {
      const next = new Set(analysis.resolvedItemIds);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      await onUpdateReview(analysis.id, { resolvedItemIds: Array.from(next) });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);
    setNotesSavedMsg(null);
    try {
      await onUpdateReview(analysis.id, { reviewerNotes: notesDraft });
      setNotesSavedMsg('Notes saved');
      setTimeout(() => setNotesSavedMsg(null), 2500);
    } finally {
      setSavingNotes(false);
    }
  }

  function handleDownloadMarkdown() {
    const markdown = generateMarkdownReport(analysis, projectName);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (analysis.fileName || 'briefready-report').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = `${safeName}-analysis-report.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handlePrintReport() {
    setActiveTab('report');
    setTimeout(() => {
      window.print();
    }, 80);
  }

  const tabs: Array<{ id: SectionTab; label: string; count?: number }> = [
    { id: 'all', label: 'All Sections' },
    { id: 'confirmed', label: 'Confirmed', count: result.confirmedRequirements.length },
    { id: 'ambiguous', label: 'Unclear', count: result.ambiguousRequirements.length },
    { id: 'missing', label: 'Missing', count: result.missingRequirements.length },
    { id: 'conflicting', label: 'Conflicting', count: result.conflictingRequirements.length },
    { id: 'report', label: 'Final Report' },
  ];

  const showConfirmed = activeTab === 'all' || activeTab === 'confirmed';
  const showAmbiguous = activeTab === 'all' || activeTab === 'ambiguous';
  const showMissing = activeTab === 'all' || activeTab === 'missing';
  const showConflicting = activeTab === 'all' || activeTab === 'conflicting';

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 print-only-container">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span className="font-mono uppercase">{analysis.fileType}</span>
              <span aria-hidden="true">·</span>
              <span>{analysis.fileName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatFileSize(analysis.fileSizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDateTime(analysis.createdAt)}</span>
            </div>

            <h2 className="mt-2 font-display text-xl font-semibold text-slate-900 tracking-tight">
              {result.documentTitle}
            </h2>

            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-3xl">
              {result.executiveSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <div className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${readiness.bgClass} ${readiness.textClass}`}>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{readiness.label}</span>
            </div>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Markdown</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF Report</span>
            </button>
          </div>
        </div>

        {/* 4 Category Counts Bar */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 rounded-lg border border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/60">
          <div className="p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Confirmed</span>
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums">
              {result.confirmedRequirements.length}
            </p>
          </div>

          <div className="p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Unclear / Ambiguous</span>
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums">
              {result.ambiguousRequirements.length}
            </p>
          </div>

          <div className="p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-violet-700">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Missing</span>
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums">
              {result.missingRequirements.length}
            </p>
          </div>

          <div className="p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Conflicting</span>
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums">
              {result.conflictingRequirements.length}
            </p>
          </div>
        </div>

        {/* Navigation Tabs & Source Document Toggle */}
        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 whitespace-nowrap self-start sm:self-auto"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{showSource ? 'Hide Source Excerpt' : 'View Source Document'}</span>
          </button>
        </div>

        {showSource && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 no-print">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Extracted Document Content ({analysis.fileName})
            </p>
            <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-64 overflow-y-auto leading-relaxed">
              {analysis.sourcePreview}
            </pre>
          </div>
        )}
      </section>

      {/* Final Requirement Analysis Report View */}
      {activeTab === 'report' ? (
        <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-8 print-only-container">
          <div className="border-b border-slate-200 pb-6">
            <p className="text-xs font-medium text-violet-700">
              BriefReady Final Requirement Analysis Report
            </p>
            <h3 className="mt-1 font-display text-2xl font-semibold text-slate-900">
              {result.documentTitle}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>Project: {projectName || analysis.projectName || 'Workspace'}</span>
              <span aria-hidden="true">·</span>
              <span>Source: {analysis.fileName}</span>
              <span aria-hidden="true">·</span>
              <span>Generated: {formatDateTime(analysis.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${readiness.textClass}`}>{readiness.label}</span>
            </div>
          </div>

          <div>
            <h4 className="font-display text-base font-semibold text-slate-900">
              Executive Assessment
            </h4>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              {result.executiveSummary}
            </p>
          </div>

          {/* Consolidated Requirements Audit Matrix */}
          <div>
            <h4 className="font-display text-base font-semibold text-slate-900 mb-3">
              Consolidated Findings Overview
            </h4>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">ID</th>
                    <th className="py-2.5 px-3.5">Classification</th>
                    <th className="py-2.5 px-3.5">Requirement / Finding</th>
                    <th className="py-2.5 px-3.5">Required Action / Verification</th>
                    <th className="py-2.5 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.confirmedRequirements.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{item.id}</td>
                      <td className="py-2.5 px-3.5 text-xs font-medium text-emerald-700 whitespace-nowrap">Confirmed</td>
                      <td className="py-2.5 px-3.5 text-slate-900 font-medium">{item.title}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 text-xs">{item.acceptanceCriteria}</td>
                      <td className="py-2.5 px-3.5 text-xs text-emerald-700 whitespace-nowrap">Verified</td>
                    </tr>
                  ))}
                  {result.ambiguousRequirements.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{item.id}</td>
                      <td className="py-2.5 px-3.5 text-xs font-medium text-amber-700 whitespace-nowrap">Unclear ({item.impact})</td>
                      <td className="py-2.5 px-3.5 text-slate-900 font-medium">{item.title}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 text-xs">{item.clarificationQuestion}</td>
                      <td className="py-2.5 px-3.5 text-xs whitespace-nowrap">
                        {resolvedSet.has(item.id) ? (
                          <span className="text-emerald-700 font-medium">Resolved</span>
                        ) : (
                          <span className="text-amber-700">Open</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {result.missingRequirements.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{item.id}</td>
                      <td className="py-2.5 px-3.5 text-xs font-medium text-violet-700 whitespace-nowrap">Missing ({item.priority})</td>
                      <td className="py-2.5 px-3.5 text-slate-900 font-medium">{item.title}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 text-xs">{item.recommendation}</td>
                      <td className="py-2.5 px-3.5 text-xs whitespace-nowrap">
                        {resolvedSet.has(item.id) ? (
                          <span className="text-emerald-700 font-medium">Addressed</span>
                        ) : (
                          <span className="text-violet-700">Gap Open</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {result.conflictingRequirements.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{item.id}</td>
                      <td className="py-2.5 px-3.5 text-xs font-medium text-rose-700 whitespace-nowrap">Conflict ({item.severity})</td>
                      <td className="py-2.5 px-3.5 text-slate-900 font-medium">{item.title}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 text-xs">{item.resolutionRecommendation}</td>
                      <td className="py-2.5 px-3.5 text-xs whitespace-nowrap">
                        {resolvedSet.has(item.id) ? (
                          <span className="text-emerald-700 font-medium">Resolved</span>
                        ) : (
                          <span className="text-rose-700">Unresolved</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pre-Development Action Plan */}
          <div>
            <h4 className="font-display text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <span>Pre-Development Action Plan</span>
            </h4>
            {result.nextSteps.length === 0 ? (
              <p className="text-sm text-slate-500">No follow-up action items recorded.</p>
            ) : (
              <ol className="space-y-2.5">
                {result.nextSteps.map((step, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-3">
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums mt-0.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="text-sm text-slate-800">{step.step}</span>
                    </div>
                    <div className="text-xs text-slate-500 whitespace-nowrap shrink-0 pl-7 sm:pl-0">
                      <span>{step.ownerRole}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">{step.priority}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Team Sign-Off & Reviewer Notes */}
          <div className="border-t border-slate-200 pt-6">
            <div className="flex items-center justify-between gap-3 mb-2">
              <label htmlFor="reviewer-notes" className="font-display text-base font-semibold text-slate-900">
                Team Reviewer Sign-Off Notes
              </label>
              {notesSavedMsg && (
                <span className="text-xs font-medium text-emerald-700">{notesSavedMsg}</span>
              )}
            </div>
            <textarea
              id="reviewer-notes"
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Record stakeholder answers, scope decisions, or sprint sign-off remarks..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <div className="mt-3 flex justify-end no-print">
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-4 py-2 text-xs font-medium text-white transition-colors min-h-[38px]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingNotes ? 'Saving...' : 'Save Reviewer Notes'}</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {/* 1. Confirmed Requirements Section */}
          {showConfirmed && (
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-emerald-50/40 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Confirmed Requirements
                    </h3>
                    <p className="text-xs text-slate-600">
                      Clear, testable specifications ready for engineering estimation.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                  {result.confirmedRequirements.length} items
                </span>
              </div>

              {result.confirmedRequirements.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No unambiguous confirmed requirements were identified in this document.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {result.confirmedRequirements.map((item) => (
                    <div key={item.id} className="p-5 sm:px-6 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-emerald-700">{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                      <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>
                      <div className="pt-1 grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                          <span className="font-medium text-slate-500 block mb-1">Source Excerpt</span>
                          <span className="text-slate-700 italic">&ldquo;{item.sourceQuote}&rdquo;</span>
                        </div>
                        <div className="rounded-lg bg-emerald-50/50 border border-emerald-200/70 p-3">
                          <span className="font-medium text-emerald-800 block mb-1">Acceptance Criteria</span>
                          <span className="text-slate-800">{item.acceptanceCriteria}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 2. Unclear or Ambiguous Requirements Section */}
          {showAmbiguous && (
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-amber-50/45 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Unclear or Ambiguous Requirements
                    </h3>
                    <p className="text-xs text-slate-600">
                      Vague phrasing or subjective constraints requiring stakeholder clarification.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                  {result.ambiguousRequirements.length} items
                </span>
              </div>

              {result.ambiguousRequirements.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No ambiguous requirements detected.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {result.ambiguousRequirements.map((item) => {
                    const isResolved = resolvedSet.has(item.id);
                    return (
                      <div key={item.id} className="p-5 sm:px-6 space-y-2.5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-amber-700">{item.id}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-amber-800">{item.impact} Impact</span>
                            </div>
                            <h4 className="mt-1 text-sm font-semibold text-slate-900">
                              {item.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            disabled={togglingId === item.id}
                            onClick={() => toggleResolved(item.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              isResolved
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isResolved ? 'Clarified' : 'Mark Clarified'}</span>
                          </button>
                        </div>

                        <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                            <span className="font-medium text-slate-500 block mb-1">Source Excerpt</span>
                            <span className="text-slate-700 italic">&ldquo;{item.sourceQuote}&rdquo;</span>
                          </div>
                          <div className="rounded-lg bg-amber-50/50 border border-amber-200/70 p-3">
                            <span className="font-medium text-amber-900 block mb-1">Question for Stakeholders</span>
                            <span className="text-slate-800">{item.clarificationQuestion}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 3. Missing Requirements Section */}
          {showMissing && (
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-violet-50/50 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-violet-600 shrink-0" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Missing Requirements
                    </h3>
                    <p className="text-xs text-slate-600">
                      Omitted edge cases, security policies, failure modes, and operational specs.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums">
                  {result.missingRequirements.length} items
                </span>
              </div>

              {result.missingRequirements.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No major missing requirements flagged.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {result.missingRequirements.map((item) => {
                    const isResolved = resolvedSet.has(item.id);
                    return (
                      <div key={item.id} className="p-5 sm:px-6 space-y-2.5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-violet-700">{item.id}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-violet-800">{item.priority} Priority</span>
                            </div>
                            <h4 className="mt-1 text-sm font-semibold text-slate-900">
                              {item.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            disabled={togglingId === item.id}
                            onClick={() => toggleResolved(item.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              isResolved
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isResolved ? 'Addressed' : 'Mark Addressed'}</span>
                          </button>
                        </div>

                        <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>

                        <div className="rounded-lg bg-violet-50/50 border border-violet-200/70 p-3 text-xs">
                          <span className="font-medium text-violet-900 block mb-1">Recommended Specification</span>
                          <span className="text-slate-800">{item.recommendation}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 4. Conflicting Requirements Section */}
          {showConflicting && (
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-rose-50/45 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Conflicting Requirements
                    </h3>
                    <p className="text-xs text-slate-600">
                      Contradictions or incompatible rules discovered across the specification.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-rose-700 tabular-nums">
                  {result.conflictingRequirements.length} items
                </span>
              </div>

              {result.conflictingRequirements.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No direct requirement conflicts were detected in this document.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {result.conflictingRequirements.map((item) => {
                    const isResolved = resolvedSet.has(item.id);
                    return (
                      <div key={item.id} className="p-5 sm:px-6 space-y-2.5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-rose-700">{item.id}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-rose-800">{item.severity} Severity</span>
                            </div>
                            <h4 className="mt-1 text-sm font-semibold text-slate-900">
                              {item.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            disabled={togglingId === item.id}
                            onClick={() => toggleResolved(item.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              isResolved
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isResolved ? 'Resolved' : 'Mark Resolved'}</span>
                          </button>
                        </div>

                        <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg bg-rose-50/40 border border-rose-200/70 p-3 space-y-1.5">
                            <span className="font-medium text-rose-900 block">Conflicting Statements</span>
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {item.conflictingStatements.map((stmt, sIdx) => (
                                <li key={sIdx}>&ldquo;{stmt}&rdquo;</li>
                              ))}
                            </ul>
                          </div>

                          <div className="rounded-lg bg-indigo-50/40 border border-indigo-200/70 p-3">
                            <span className="font-medium text-blue-900 block mb-1">Resolution Recommendation</span>
                            <span className="text-slate-800">{item.resolutionRecommendation}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
