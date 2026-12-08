import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Project } from '../types.ts';

interface ProjectModalProps {
  initialProject?: Project | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    description: string;
    clientOrTeam: string;
    status?: Project['status'];
  }) => Promise<void>;
}

export function ProjectModal({ initialProject, onClose, onSave }: ProjectModalProps) {
  const [name, setName] = useState(initialProject?.name ?? '');
  const [clientOrTeam, setClientOrTeam] = useState(initialProject?.clientOrTeam ?? '');
  const [description, setDescription] = useState(initialProject?.description ?? '');
  const [status, setStatus] = useState<Project['status']>(initialProject?.status ?? 'Active');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        clientOrTeam: clientOrTeam.trim(),
        status: initialProject ? status : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px] no-print">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="project-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {initialProject ? 'Edit Project' : 'Create New Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="project-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Customer Billing Portal v2"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="project-team" className="block text-sm font-medium text-slate-700 mb-1.5">
              Team or Client
            </label>
            <input
              id="project-team"
              type="text"
              maxLength={120}
              value={clientOrTeam}
              onChange={(e) => setClientOrTeam(e.target.value)}
              placeholder="e.g., Core Platform Squad"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="project-description" className="block text-sm font-medium text-slate-700 mb-1.5">
              Scope & Context
            </label>
            <textarea
              id="project-description"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe the software goals, target users, or architectural constraints..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {initialProject && (
            <div>
              <label htmlFor="project-status" className="block text-sm font-medium text-slate-700 mb-1.5">
                Project Status
              </label>
              <select
                id="project-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as Project['status'])}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="Active">Active</option>
                <option value="In Review">In Review</option>
                <option value="Ready">Ready</option>
              </select>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors min-h-[40px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2 text-sm font-medium text-white transition-colors min-h-[40px]"
            >
              {saving ? 'Saving...' : initialProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
