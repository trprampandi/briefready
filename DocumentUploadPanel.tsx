import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SAMPLE_REQUIREMENTS_TEXT, formatFileSize } from '../lib/sampleRequirements.ts';

interface DocumentUploadPanelProps {
  projectName?: string;
  analyzing: boolean;
  onAnalyze: (payload: { file?: File; rawText?: string; documentName?: string }) => Promise<void>;
}

export function DocumentUploadPanel({
  projectName,
  analyzing,
  onAnalyze,
}: DocumentUploadPanelProps) {
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [documentName, setDocumentName] = useState('');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function validateAndSetFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.pdf') && !ext.endsWith('.txt')) {
      setError('Unsupported file format. Please select a .pdf or .txt requirement document.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB upload limit.');
      return;
    }
    setSelectedFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    validateAndSetFile(file);
  }

  function handleLoadSample() {
    setError(null);
    setInputMode('text');
    setDocumentName('Customer_Billing_Portal_PRD_v2.1.txt');
    setRawText(SAMPLE_REQUIREMENTS_TEXT);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      if (inputMode === 'file') {
        if (!selectedFile) {
          setError('Please choose a PDF or TXT document to analyze.');
          return;
        }
        await onAnalyze({ file: selectedFile });
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } else {
        if (rawText.trim().length < 30) {
          setError('Please enter at least 30 characters of requirement text.');
          return;
        }
        await onAnalyze({
          rawText: rawText.trim(),
          documentName: documentName.trim() || 'Requirements Specification',
        });
        setRawText('');
        setDocumentName('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Requirement analysis failed.');
    }
  }

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-6 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Upload &amp; Analyze Requirement Document
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {projectName
              ? `Analyzing specifications for ${projectName} · Accepts PDF or TXT up to 10 MB`
              : 'Upload a PDF or TXT specification to identify confirmed, unclear, missing, and conflicting requirements.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={analyzing}
            className="text-xs font-medium text-violet-700 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-lg px-3 py-1.5 transition-colors whitespace-nowrap"
          >
            Load Sample PRD
          </button>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setInputMode('file');
                setError(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              PDF / TXT File
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('text');
                setError(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'text' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Paste Text
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {inputMode === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => !analyzing && fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-50/60'
                : selectedFile
                  ? 'border-indigo-300 bg-indigo-50/40'
                  : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50/70'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              disabled={analyzing}
              onChange={(e) => validateAndSetFile(e.target.files?.[0])}
              className="sr-only"
            />

            {selectedFile ? (
              <div className="space-y-1.5">
                <div className="mx-auto w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs font-mono text-slate-500 tabular-nums">
                  {formatFileSize(selectedFile.size)} · Ready for AI analysis
                </p>
                <p className="text-xs text-blue-600 font-medium pt-1">
                  Click to choose a different file
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="mx-auto w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 text-blue-600 flex items-center justify-center">
                  <FileUp className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-slate-900">
                  Drag and drop your PDF or TXT requirement document, or{' '}
                  <span className="text-blue-600 underline underline-offset-2">browse files</span>
                </p>
                <p className="text-xs text-slate-500">
                  Supports Product Requirement Docs (PRDs), BRDs, user stories, and functional specs (.pdf, .txt)
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor="doc-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                Document Title
              </label>
              <input
                id="doc-title-input"
                type="text"
                disabled={analyzing}
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="e.g., Mobile Checkout PRD v1.4"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="raw-req-text" className="block text-xs font-medium text-slate-700 mb-1">
                Requirement Specification Content
              </label>
              <textarea
                id="raw-req-text"
                rows={7}
                disabled={analyzing}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste user stories, functional requirements, or product brief text here..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-sans text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            AI inspects for confirmed criteria, ambiguity, missing specs, and internal contradictions.
          </p>

          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing Requirements...</span>
              </>
            ) : (
              <>
                {inputMode === 'file' ? <Upload className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                <span>Run AI Analysis</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
