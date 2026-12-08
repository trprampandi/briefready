import type { Project, ProjectAnalysis } from '../types.ts';

export const SAMPLE_REQUIREMENTS_TEXT = `Product Requirement Document: Customer Portal & Billing Upgrade (v2.1)

1. Overview
We are rebuilding the self-service customer portal to allow B2B team admins to manage seats, download monthly invoices, and switch subscription tiers without contacting support.

2. User Authentication & Access
- Users must log in with email and password.
- Session should stay active for a reasonable amount of time so users are not annoyed.
- Section 2.3: Only Account Owners may view or change billing settings.
- Section 4.1: Team Admins can upgrade plans, add seats, and update the company credit card on file.

3. Subscription & Seat Management
- Customers can upgrade from Starter ($29/mo) to Growth ($99/mo) immediately.
- Seat additions should prorate automatically on the next billing cycle.
- The system must load the billing dashboard very quickly for all users.
- Users can export invoice history as PDF files.

4. Notifications & Integrations
- Send an email receipt when a payment succeeds.
- Sync customer subscription status with our CRM in real time.
- Support SSO for enterprise customers later.

5. Data Retention
- Store all invoice records for 7 years for tax compliance.
- When an organization deletes its account, all organization and billing data must be permanently erased within 24 hours.`;

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateMarkdownReport(analysis: ProjectAnalysis, projectName?: string): string {
  const { result } = analysis;
  const resolved = new Set(analysis.resolvedItemIds);
  const lines: string[] = [
    `# BriefReady — Final Requirement Analysis Report`,
    ``,
    `- **Project:** ${projectName || analysis.projectName || 'Project Workspace'}`,
    `- **Document:** ${result.documentTitle} (${analysis.fileName})`,
    `- **Readiness Status:** ${result.readinessStatus}`,
    `- **Analyzed On:** ${formatDateTime(analysis.createdAt)}`,
    ``,
    `## Executive Summary`,
    ``,
    result.executiveSummary,
    ``,
    `## Summary Counts`,
    ``,
    `| Category | Count |`,
    `| :--- | ---: |`,
    `| Confirmed Requirements | ${result.confirmedRequirements.length} |`,
    `| Unclear / Ambiguous | ${result.ambiguousRequirements.length} |`,
    `| Missing Requirements | ${result.missingRequirements.length} |`,
    `| Conflicting Requirements | ${result.conflictingRequirements.length} |`,
    ``,
    `## 1. Confirmed Requirements (${result.confirmedRequirements.length})`,
    ``,
  ];

  if (result.confirmedRequirements.length === 0) {
    lines.push(`_No confirmed requirements identified._`, ``);
  } else {
    for (const item of result.confirmedRequirements) {
      lines.push(
        `### ${item.id}: ${item.title} (${item.category})`,
        `${item.description}`,
        `- **Source Excerpt:** "${item.sourceQuote}"`,
        `- **Acceptance Criteria:** ${item.acceptanceCriteria}`,
        ``
      );
    }
  }

  lines.push(`## 2. Unclear or Ambiguous Requirements (${result.ambiguousRequirements.length})`, ``);
  if (result.ambiguousRequirements.length === 0) {
    lines.push(`_No ambiguous requirements identified._`, ``);
  } else {
    for (const item of result.ambiguousRequirements) {
      const mark = resolved.has(item.id) ? ' [Resolved]' : '';
      lines.push(
        `### ${item.id}: ${item.title}${mark} (${item.impact} Impact · ${item.category})`,
        `${item.description}`,
        `- **Source Excerpt:** "${item.sourceQuote}"`,
        `- **Clarification Needed:** ${item.clarificationQuestion}`,
        ``
      );
    }
  }

  lines.push(`## 3. Missing Requirements (${result.missingRequirements.length})`, ``);
  if (result.missingRequirements.length === 0) {
    lines.push(`_No missing requirements identified._`, ``);
  } else {
    for (const item of result.missingRequirements) {
      const mark = resolved.has(item.id) ? ' [Addressed]' : '';
      lines.push(
        `### ${item.id}: ${item.title}${mark} (${item.priority} Priority · ${item.category})`,
        `${item.description}`,
        `- **Recommendation:** ${item.recommendation}`,
        ``
      );
    }
  }

  lines.push(`## 4. Conflicting Requirements (${result.conflictingRequirements.length})`, ``);
  if (result.conflictingRequirements.length === 0) {
    lines.push(`_No conflicting requirements identified._`, ``);
  } else {
    for (const item of result.conflictingRequirements) {
      const mark = resolved.has(item.id) ? ' [Resolved]' : '';
      lines.push(
        `### ${item.id}: ${item.title}${mark} (${item.severity} Severity)`,
        `${item.description}`,
        `- **Conflicting Statements:**`,
        ...item.conflictingStatements.map((s) => `  - "${s}"`),
        `- **Resolution Recommendation:** ${item.resolutionRecommendation}`,
        ``
      );
    }
  }

  lines.push(`## 5. Pre-Development Action Plan`, ``);
  if (result.nextSteps.length === 0) {
    lines.push(`_No action items generated._`, ``);
  } else {
    result.nextSteps.forEach((step, idx) => {
      lines.push(`${idx + 1}. **[${step.priority}] (${step.ownerRole})** ${step.step}`);
    });
    lines.push(``);
  }

  if (analysis.reviewerNotes.trim()) {
    lines.push(`## Team Reviewer Notes`, ``, analysis.reviewerNotes.trim(), ``);
  }

  return lines.join('\n');
}

export function getReadinessStyle(status: Project['latestReadiness'] | ProjectAnalysis['result']['readinessStatus']) {
  switch (status) {
    case 'Ready for Development':
      return {
        textClass: 'text-emerald-700',
        bgClass: 'bg-emerald-50 border-emerald-200',
        label: 'Ready for Development',
      };
    case 'Critical Gaps Found':
      return {
        textClass: 'text-rose-700',
        bgClass: 'bg-rose-50 border-rose-200',
        label: 'Critical Gaps Found',
      };
    default:
      return {
        textClass: 'text-amber-700',
        bgClass: 'bg-amber-50 border-amber-200',
        label: 'Needs Clarification',
      };
  }
}
