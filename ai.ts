import { GoogleGenAI, Type } from '@google/genai';
import { extractText, getDocumentProxy } from 'unpdf';
import type { AnalysisResultData } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
  try {
    const uint8 = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(uint8);
    const { text } = await extractText(pdf, { mergePages: true });
    return (text ?? '').trim();
  } catch (err) {
    console.warn('PDF text extraction fallback triggered:', err instanceof Error ? err.message : err);
    return '';
  }
}

const analysisResponseSchema = {
  type: Type.OBJECT,
  properties: {
    documentTitle: {
      type: Type.STRING,
      description: 'Concise descriptive title of the requirements document or feature scope.',
    },
    executiveSummary: {
      type: Type.STRING,
      description: '2-4 sentence architectural and product-readiness summary for engineering leads.',
    },
    readinessStatus: {
      type: Type.STRING,
      description: 'Must be exactly one of: "Ready for Development", "Needs Clarification", or "Critical Gaps Found".',
    },
    confirmedRequirements: {
      type: Type.ARRAY,
      description: 'Requirements that are clear, unambiguous, testable, and ready for engineering estimation.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short identifier such as REQ-C1' },
          title: { type: Type.STRING },
          category: { type: Type.STRING, description: 'Functional, Security, Integration, Data, UX, or Performance' },
          description: { type: Type.STRING },
          sourceQuote: { type: Type.STRING, description: 'Short verbatim or near-verbatim excerpt from the document.' },
          acceptanceCriteria: { type: Type.STRING, description: 'Concrete testable criterion engineers can verify.' },
        },
        required: ['id', 'title', 'category', 'description', 'sourceQuote', 'acceptanceCriteria'],
      },
    },
    ambiguousRequirements: {
      type: Type.ARRAY,
      description: 'Requirements that are vague, underspecified, subjective, or open to multiple interpretations.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short identifier such as REQ-A1' },
          title: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING, description: 'What is unclear or underspecified.' },
          sourceQuote: { type: Type.STRING },
          clarificationQuestion: { type: Type.STRING, description: 'Exact question to ask the stakeholder before sprint start.' },
          impact: { type: Type.STRING, description: 'High, Medium, or Low' },
        },
        required: ['id', 'title', 'category', 'description', 'sourceQuote', 'clarificationQuestion', 'impact'],
      },
    },
    missingRequirements: {
      type: Type.ARRAY,
      description: 'Important functional, edge-case, security, error-handling, or non-functional requirements missing from the document.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short identifier such as REQ-M1' },
          title: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING, description: 'Why this gap matters for engineering delivery.' },
          recommendation: { type: Type.STRING, description: 'Specific requirement to add.' },
          priority: { type: Type.STRING, description: 'Critical, High, or Medium' },
        },
        required: ['id', 'title', 'category', 'description', 'recommendation', 'priority'],
      },
    },
    conflictingRequirements: {
      type: Type.ARRAY,
      description: 'Direct contradictions, incompatible constraints, or inconsistent rules across the document.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short identifier such as REQ-X1' },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          conflictingStatements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 or more statements from the document that contradict each other.',
          },
          resolutionRecommendation: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'High or Medium' },
        },
        required: ['id', 'title', 'description', 'conflictingStatements', 'resolutionRecommendation', 'severity'],
      },
    },
    nextSteps: {
      type: Type.ARRAY,
      description: 'Concrete pre-development action items ordered by urgency.',
      items: {
        type: Type.OBJECT,
        properties: {
          step: { type: Type.STRING },
          ownerRole: { type: Type.STRING, description: 'e.g., Product Manager, Tech Lead, Security, Designer' },
          priority: { type: Type.STRING, description: 'Immediate, Before Sprint, or Nice to Have' },
        },
        required: ['step', 'ownerRole', 'priority'],
      },
    },
  },
  required: [
    'documentTitle',
    'executiveSummary',
    'readinessStatus',
    'confirmedRequirements',
    'ambiguousRequirements',
    'missingRequirements',
    'conflictingRequirements',
    'nextSteps',
  ],
};

function normalizeAnalysisResult(raw: Partial<AnalysisResultData>, fallbackTitle: string): AnalysisResultData {
  const validStatuses = new Set(['Ready for Development', 'Needs Clarification', 'Critical Gaps Found']);
  const readinessStatus = validStatuses.has(raw.readinessStatus ?? '')
    ? (raw.readinessStatus as AnalysisResultData['readinessStatus'])
    : (raw.conflictingRequirements?.length ?? 0) > 0 || (raw.missingRequirements?.length ?? 0) >= 3
      ? 'Critical Gaps Found'
      : (raw.ambiguousRequirements?.length ?? 0) > 0
        ? 'Needs Clarification'
        : 'Ready for Development';

  return {
    documentTitle: raw.documentTitle?.trim() || fallbackTitle,
    executiveSummary: raw.executiveSummary?.trim() || 'Requirements analysis completed.',
    readinessStatus,
    confirmedRequirements: Array.isArray(raw.confirmedRequirements) ? raw.confirmedRequirements : [],
    ambiguousRequirements: Array.isArray(raw.ambiguousRequirements) ? raw.ambiguousRequirements : [],
    missingRequirements: Array.isArray(raw.missingRequirements) ? raw.missingRequirements : [],
    conflictingRequirements: Array.isArray(raw.conflictingRequirements) ? raw.conflictingRequirements : [],
    nextSteps: Array.isArray(raw.nextSteps) ? raw.nextSteps : [],
  };
}

export async function analyzeRequirementsWithGemini(params: {
  projectName: string;
  projectDescription: string;
  fileName: string;
  fileType: 'pdf' | 'txt' | 'text';
  extractedText: string;
  pdfBuffer?: Buffer;
}): Promise<AnalysisResultData> {
  const ai = getGeminiClient();

  const systemInstruction = `You are a Principal Software Architect and Lead Business Systems Analyst performing a pre-development requirements audit for BriefReady.
Your mission is to help software development teams find every risk before engineering sprint work begins.
Examine the uploaded requirement specification thoroughly and classify findings into:
1. confirmedRequirements: Clear, concrete, testable requirements with verifiable acceptance criteria.
2. ambiguousRequirements: Vague, subjective ("fast", "user-friendly", "secure", "etc."), or underspecified requirements, each paired with a sharp clarification question for stakeholders.
3. missingRequirements: Essential omissions such as authentication/authorization edge cases, error/offline states, rate limiting, data retention, audit logging, accessibility, mobile responsiveness, or API failure handling relevant to this specific system.
4. conflictingRequirements: Contradictions between sections (e.g., conflicting timelines, incompatible permissions, contradictory business rules, inconsistent data formats). If no direct conflicts exist, return an empty array [].

Be specific, grounded strictly in the provided document, quote exact lines when applicable, and avoid generic boilerplate.`;

  const contextPrompt = `Project Name: ${params.projectName}
Project Context: ${params.projectDescription || 'Not specified'}
Document Filename: ${params.fileName}

Analyze the requirement document below and produce the structured JSON audit.`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (params.fileType === 'pdf' && params.pdfBuffer && params.extractedText.length < 400) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: params.pdfBuffer.toString('base64'),
      },
    });
    parts.push({ text: contextPrompt });
  } else {
    const truncatedText = params.extractedText.slice(0, 180000);
    parts.push({
      text: `${contextPrompt}\n\n--- REQUIREMENT DOCUMENT CONTENT ---\n${truncatedText}`,
    });
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: analysisResponseSchema,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('AI returned an empty analysis response.');
      }
      const parsed = JSON.parse(rawText) as Partial<AnalysisResultData>;
      return normalizeAnalysisResult(parsed, params.fileName);
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  const message = lastError instanceof Error ? lastError.message : 'Failed to analyze requirements with Gemini.';
  throw new Error(message);
}
