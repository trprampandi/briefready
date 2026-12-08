import { useEffect, useState } from 'react';
import { FolderPlus, Plus } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { Project } from '../types.ts';
import { DocumentUploadPanel } from './DocumentUploadPanel.tsx';

interface QuickAnalyzeViewProps {
  projects: Project[];
  onNewProject: () => void;
  onAnalysisCreated: (projectId: string, analysisId: string) => Promise<void>;
}

export function QuickAnalyzeView({
  projects,
  onNewProject,
  onAnalysisCreated,
}: QuickAnalyzeViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    } else if (selectedProjectId && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id ?? '');
    }
  }, [projects, selectedProjectId]);

  async function handleAnalyze(payload: { file?: File; rawText?: string; documentName?: string }) {
    if (!selectedProjectId) {
      throw new Error('Please select or create a project first.');
    }
    setAnalyzing(true);
    try {
      const res = await api.analyzeDocument(selectedProjectId, payload);
      await onAnalysisCreated(selectedProjectId, res.analysis.id);
    } finally {
      setAnalyzing(false);
    }
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
          Analyze Requirement Document
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose a target project, upload your PDF or TXT specification, and generate a structured AI audit.
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <FolderPlus className="w-9 h-9 text-blue-500 mx-auto" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            Create a project before analyzing documents
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Every requirement analysis is saved inside a project workspace so your team can track revisions over time.
          </p>
          <button
            type="button"
            onClick={onNewProject}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </button>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex-1 max-w-md">
              <label htmlFor="target-project-select" className="block text-sm font-medium text-slate-700 mb-1.5">
                Target Project
              </label>
              <select
                id="target-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.clientOrTeam ? `(${p.clientOrTeam})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>

          <DocumentUploadPanel
            projectName={selectedProject?.name}
            analyzing={analyzing}
            onAnalyze={handleAnalyze}
          />
        </>
      )}
    </div>
  );
}
