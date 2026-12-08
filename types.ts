export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  clientOrTeam: string;
  status: 'Active' | 'In Review' | 'Ready';
  createdAt: string;
  updatedAt: string;
  analysisCount?: number;
  lastAnalyzedAt?: string | null;
  latestReadiness?: ReadinessStatus | null;
}

export type ReadinessStatus =
  | 'Ready for Development'
  | 'Needs Clarification'
  | 'Critical Gaps Found';

export interface ConfirmedRequirement {
  id: string;
  title: string;
  category: string;
  description: string;
  sourceQuote: string;
  acceptanceCriteria: string;
}

export interface AmbiguousRequirement {
  id: string;
  title: string;
  category: string;
  description: string;
  sourceQuote: string;
  clarificationQuestion: string;
  impact: 'High' | 'Medium' | 'Low';
}

export interface MissingRequirement {
  id: string;
  title: string;
  category: string;
  description: string;
  recommendation: string;
  priority: 'Critical' | 'High' | 'Medium';
}

export interface ConflictingRequirement {
  id: string;
  title: string;
  description: string;
  conflictingStatements: string[];
  resolutionRecommendation: string;
  severity: 'High' | 'Medium';
}

export interface ActionStep {
  step: string;
  ownerRole: string;
  priority: 'Immediate' | 'Before Sprint' | 'Nice to Have';
}

export interface AnalysisResultData {
  documentTitle: string;
  executiveSummary: string;
  readinessStatus: ReadinessStatus;
  confirmedRequirements: ConfirmedRequirement[];
  ambiguousRequirements: AmbiguousRequirement[];
  missingRequirements: MissingRequirement[];
  conflictingRequirements: ConflictingRequirement[];
  nextSteps: ActionStep[];
}

export interface ProjectAnalysis {
  id: string;
  projectId: string;
  projectName?: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'txt' | 'text';
  fileSizeBytes: number;
  sourcePreview: string;
  result: AnalysisResultData;
  resolvedItemIds: string[];
  reviewerNotes: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalProjects: number;
  totalAnalyses: number;
  totalConfirmed: number;
  totalGapsAndConflicts: number;
  recentProjects: Project[];
  recentAnalyses: ProjectAnalysis[];
}
