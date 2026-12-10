import type {
  DashboardSummary,
  Project,
  ProjectAnalysis,
  User,
} from '../types.ts';

let authTokenInMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

export class ApiError extends Error {
  status: number;
  requiresVerification?: boolean;
  email?: string;
  deliveryMode?: 'smtp';
  retryAfterSeconds?: number;
  cooldownSeconds?: number;
  expiresInMinutes?: number;

  constructor(
    message: string,
    status: number,
    extra?: {
      requiresVerification?: boolean;
      email?: string;
      deliveryMode?: 'smtp';
      retryAfterSeconds?: number;
      cooldownSeconds?: number;
      expiresInMinutes?: number;
    }
  ) {
    super(message);
    this.status = status;
    this.requiresVerification = extra?.requiresVerification;
    this.email = extra?.email;
    this.deliveryMode = extra?.deliveryMode;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
    this.cooldownSeconds = extra?.cooldownSeconds;
    this.expiresInMinutes = extra?.expiresInMinutes;
  }
}

export interface AuthCodeResponse {
  ok?: boolean;
  requiresVerification?: boolean;
  email?: string;
  deliveryMode?: 'smtp';
  cooldownSeconds?: number;
  expiresInMinutes?: number;
  message?: string;
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'BriefReady');

  if (authTokenInMemory) {
    headers.set('Authorization', `Bearer ${authTokenInMemory}`);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : { error: await response.text() };

  if (!response.ok) {
    throw new ApiError(
      payload?.error || `Request failed (${response.status})`,
      response.status,
      {
        requiresVerification: payload?.requiresVerification,
        email: payload?.email,
        deliveryMode: payload?.deliveryMode,
        retryAfterSeconds: payload?.retryAfterSeconds,
        cooldownSeconds: payload?.cooldownSeconds,
        expiresInMinutes: payload?.expiresInMinutes,
      }
    );
  }

  return payload as T;
}

export const api = {
  async register(data: {
    name: string;
    email: string;
    password: string;
    role: string;
  }): Promise<AuthCodeResponse> {
    return request<AuthCodeResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async verifyOtp(data: { email: string; code: string }): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setAuthToken(res.token);
    return res;
  },

  async resendVerification(data: { email: string }): Promise<AuthCodeResponse> {
    return request<AuthCodeResponse>('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async login(data: { email: string; password: string }): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setAuthToken(res.token);
    return res;
  },

  async requestLoginOtp(data: { email: string }): Promise<AuthCodeResponse> {
    return request<AuthCodeResponse>('/api/auth/request-login-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async verifyLoginOtp(data: { email: string; code: string }): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('/api/auth/verify-login-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setAuthToken(res.token);
    return res;
  },

  async forgotPassword(data: { email: string }): Promise<AuthCodeResponse> {
    return request<AuthCodeResponse>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async resetPassword(data: { email: string; code: string; newPassword: string }): Promise<{ ok: boolean; message: string }> {
    return request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getSession(): Promise<{ user: User }> {
    return request<{ user: User }>('/api/auth/me');
  },

  async logout(): Promise<void> {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  async getDashboard(): Promise<DashboardSummary> {
    return request<DashboardSummary>('/api/dashboard');
  },

  async getProjects(): Promise<{ projects: Project[] }> {
    return request<{ projects: Project[] }>('/api/projects');
  },

  async createProject(data: { name: string; description: string; clientOrTeam: string }): Promise<{ project: Project }> {
    return request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateProject(
    id: string,
    data: Partial<{ name: string; description: string; clientOrTeam: string; status: Project['status'] }>
  ): Promise<{ project: Project }> {
    return request<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteProject(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getAnalyses(projectId?: string): Promise<{ analyses: ProjectAnalysis[] }> {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return request<{ analyses: ProjectAnalysis[] }>(`/api/analyses${qs}`);
  },

  async analyzeDocument(
    projectId: string,
    payload: { file?: File; rawText?: string; documentName?: string }
  ): Promise<{ analysis: ProjectAnalysis }> {
    if (payload.file) {
      const formData = new FormData();
      formData.append('file', payload.file);
      return request<{ analysis: ProjectAnalysis }>(`/api/projects/${encodeURIComponent(projectId)}/analyze`, {
        method: 'POST',
        body: formData,
      });
    }

    return request<{ analysis: ProjectAnalysis }>(`/api/projects/${encodeURIComponent(projectId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({
        rawText: payload.rawText ?? '',
        documentName: payload.documentName ?? 'Requirements Specification',
      }),
    });
  },

  async updateAnalysisReview(
    analysisId: string,
    data: { resolvedItemIds?: string[]; reviewerNotes?: string }
  ): Promise<{ analysis: ProjectAnalysis }> {
    return request<{ analysis: ProjectAnalysis }>(`/api/analyses/${encodeURIComponent(analysisId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteAnalysis(analysisId: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/analyses/${encodeURIComponent(analysisId)}`, {
      method: 'DELETE',
    });
  },
};
