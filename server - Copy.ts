import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { analyzeRequirementsWithGemini, extractTextFromPdfBuffer } from './server/ai.ts';
import {
  OTP_EXPIRY_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS,
  checkOtpRateLimit,
  cleanupExpiredSessions,
  createSession,
  db,
  deleteAuthCode,
  hashPassword,
  hashToken,
  isValidGmailAddress,
  issueAuthCode,
  recordOtpSendAttempt,
  verifyAuthCode,
  verifyPassword,
} from './server/db.ts';
import {
  getSmtpEnvStatus,
  sendAuthCodeEmail,
} from './server/email.ts';
import type { AnalysisResultData, Project, ProjectAnalysis, User } from './src/types.ts';

interface AuthenticatedRequest extends Request {
  user?: User;
  authViaCookie?: boolean;
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', true);

app.use(express.json({ limit: '2mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validMime = file.mimetype === 'application/pdf' || file.mimetype === 'text/plain' || file.mimetype === 'application/octet-stream';
    if ((ext === '.pdf' || ext === '.txt') && validMime) {
      cb(null, true);
    } else {
      cb(new Error('Only .pdf and .txt requirement documents are supported.'));
    }
  },
});

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `briefready_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${7 * 24 * 60 * 60}`
    );
  }
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      'briefready_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    );
  }
}

function authenticateRequest(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  cleanupExpiredSessions();

  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.briefready_session) {
      token = cookies.briefready_session;
      viaCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    const hasCustomHeader = req.headers['x-requested-with'] === 'BriefReady';
    let originMatches = false;
    if (origin && host) {
      try {
        const parsedOrigin = new URL(origin);
        originMatches = parsedOrigin.host === host;
      } catch {
        originMatches = false;
      }
    }
    if (!hasCustomHeader && !originMatches) {
      res.status(403).json({ error: 'Cross-origin request verification failed.' });
      return;
    }
  }

  const tokenHash = hashToken(token);
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.email_verified = 1
  `).get(tokenHash, new Date().toISOString()) as {
    id: string;
    name: string;
    email: string;
    role: string;
    created_at: string;
  } | undefined;

  if (!row) {
    res.status(401).json({ error: 'Session is invalid or expired.' });
    return;
  }

  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
  req.authViaCookie = viaCookie;
  next();
}

function mapProjectRow(row: {
  id: string;
  user_id: string;
  name: string;
  description: string;
  client_or_team: string;
  status: string;
  created_at: string;
  updated_at: string;
  analysis_count?: number;
  last_analyzed_at?: string | null;
  latest_result_json?: string | null;
}): Project {
  let latestReadiness: Project['latestReadiness'] = null;
  if (row.latest_result_json) {
    try {
      const parsed = JSON.parse(row.latest_result_json) as Partial<AnalysisResultData>;
      latestReadiness = parsed.readinessStatus ?? null;
    } catch {
      latestReadiness = null;
    }
  }

  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    clientOrTeam: row.client_or_team,
    status: (row.status === 'In Review' || row.status === 'Ready' ? row.status : 'Active'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    analysisCount: row.analysis_count ?? 0,
    lastAnalyzedAt: row.last_analyzed_at ?? null,
    latestReadiness,
  };
}

function mapAnalysisRow(row: {
  id: string;
  project_id: string;
  project_name?: string;
  user_id: string;
  file_name: string;
  file_type: string;
  file_size_bytes: number;
  source_text: string;
  result_json: string;
  resolved_ids_json: string;
  reviewer_notes: string;
  created_at: string;
}): ProjectAnalysis {
  let result: AnalysisResultData;
  try {
    result = JSON.parse(row.result_json) as AnalysisResultData;
  } catch {
    result = {
      documentTitle: row.file_name,
      executiveSummary: 'Stored analysis data could not be parsed.',
      readinessStatus: 'Needs Clarification',
      confirmedRequirements: [],
      ambiguousRequirements: [],
      missingRequirements: [],
      conflictingRequirements: [],
      nextSteps: [],
    };
  }

  let resolvedItemIds: string[] = [];
  try {
    const parsedIds = JSON.parse(row.resolved_ids_json);
    if (Array.isArray(parsedIds)) {
      resolvedItemIds = parsedIds.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    resolvedItemIds = [];
  }

  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    userId: row.user_id,
    fileName: row.file_name,
    fileType: row.file_type === 'pdf' ? 'pdf' : row.file_type === 'txt' ? 'txt' : 'text',
    fileSizeBytes: row.file_size_bytes,
    sourcePreview: row.source_text.slice(0, 12000),
    result,
    resolvedItemIds,
    reviewerNotes: row.reviewer_notes,
    createdAt: row.created_at,
  };
}

function getClientIp(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || '').trim();
}

// --- Health / Environment Presence Check (boolean only, never exposes secret values) ---
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    smtp: getSmtpEnvStatus(),
  });
});

// --- Auth Routes ---
app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = typeof req.body?.role === 'string' && req.body.role.trim() ? req.body.role.trim().slice(0, 60) : 'Product Lead';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    if (!isValidGmailAddress(email)) {
      res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const purpose = 'verify_email';
    const clientIp = getClientIp(req);

    const existingUser = db.prepare(`SELECT id, email_verified FROM users WHERE email = ?`).get(email) as
      | { id: string; email_verified: number }
      | undefined;

    if (existingUser) {
      if (existingUser.email_verified === 1) {
        res.status(409).json({ error: 'An account with this Gmail address already exists.' });
        return;
      }

      const rateLimit = checkOtpRateLimit(email, purpose, clientIp);
      if (!rateLimit.allowed) {
        res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
        res.status(429).json({
          error: rateLimit.reason || 'Please wait before requesting another verification OTP.',
          requiresVerification: true,
          email,
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        });
        return;
      }

      const { hash, salt } = hashPassword(password);
      db.prepare(`
        UPDATE users
        SET name = ?, role = ?, password_hash = ?, password_salt = ?
        WHERE id = ?
      `).run(name, role, hash, salt, existingUser.id);

      const { code } = issueAuthCode(email, purpose);
      try {
        const delivery = await sendAuthCodeEmail({
          toEmail: email,
          userName: name,
          purpose,
          code,
          expiresInMinutes: OTP_EXPIRY_MINUTES,
        });
        recordOtpSendAttempt(email, purpose, clientIp);

        res.status(200).json({
          requiresVerification: true,
          email,
          deliveryMode: delivery.deliveryMode,
          cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
          expiresInMinutes: OTP_EXPIRY_MINUTES,
          message: '6-digit verification OTP sent to your Gmail address.',
        });
        return;
      } catch (sendErr) {
        deleteAuthCode(email, purpose);
        throw sendErr;
      }
    }

    const rateLimit = checkOtpRateLimit(email, purpose, clientIp);
    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      res.status(429).json({
        error: rateLimit.reason || 'Too many OTP requests. Please wait before trying again.',
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, name, email, role, password_hash, password_salt, email_verified, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `).run(userId, name, email, role, hash, salt, now);

    const { code } = issueAuthCode(email, purpose);
    try {
      const delivery = await sendAuthCodeEmail({
        toEmail: email,
        userName: name,
        purpose,
        code,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
      recordOtpSendAttempt(email, purpose, clientIp);

      res.status(201).json({
        requiresVerification: true,
        email,
        deliveryMode: delivery.deliveryMode,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
        message: '6-digit verification OTP sent to your Gmail address.',
      });
    } catch (sendErr) {
      deleteAuthCode(email, purpose);
      db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
      throw sendErr;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to register account.';
    res.status(500).json({ error: msg });
  }
});

function handleVerifyRegistrationOtp(req: Request, res: Response) {
  const rawEmail = typeof req.body?.email === 'string'
    ? req.body.email
    : typeof req.body?.target === 'string'
      ? req.body.target
      : '';
  const email = rawEmail.trim().toLowerCase();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Please enter the 6-digit verification OTP.' });
    return;
  }

  if (!isValidGmailAddress(email)) {
    res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
    return;
  }

  const userRow = db.prepare(`
    SELECT id, name, email, role, email_verified, created_at
    FROM users
    WHERE email = ?
  `).get(email) as
    | {
        id: string;
        name: string;
        email: string;
        role: string;
        email_verified: number;
        created_at: string;
      }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const check = verifyAuthCode(email, 'verify_email', code);
  if (!check.valid) {
    res.status(400).json({ error: check.reason || 'Invalid verification OTP.' });
    return;
  }

  db.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).run(userRow.id);

  const { token } = createSession(userRow.id);
  setSessionCookie(req, res, token);

  res.json({
    token,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      createdAt: userRow.created_at,
    },
  });
}

app.post('/api/auth/verify-otp', handleVerifyRegistrationOtp);
app.post('/api/auth/verify-email', handleVerifyRegistrationOtp);

app.post('/api/auth/resend-verification', async (req: Request, res: Response) => {
  try {
    const rawEmail = typeof req.body?.email === 'string'
      ? req.body.email
      : typeof req.body?.target === 'string'
        ? req.body.target
        : '';
    const email = rawEmail.trim().toLowerCase();

    if (!isValidGmailAddress(email)) {
      res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
      return;
    }

    const userRow = db.prepare(`
      SELECT id, name, email, email_verified
      FROM users
      WHERE email = ?
    `).get(email) as
      | { id: string; name: string; email: string; email_verified: number }
      | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'No account found for this Gmail address.' });
      return;
    }

    if (userRow.email_verified === 1) {
      res.status(400).json({ error: 'This Gmail address is already verified. You can sign in directly.' });
      return;
    }

    const purpose = 'verify_email';
    const clientIp = getClientIp(req);
    const rateLimit = checkOtpRateLimit(email, purpose, clientIp);
    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      res.status(429).json({
        error: rateLimit.reason || 'Please wait before requesting another OTP.',
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
      return;
    }

    const { code } = issueAuthCode(email, purpose);
    try {
      const delivery = await sendAuthCodeEmail({
        toEmail: email,
        userName: userRow.name,
        purpose,
        code,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
      recordOtpSendAttempt(email, purpose, clientIp);

      res.json({
        ok: true,
        email,
        deliveryMode: delivery.deliveryMode,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
        message: 'A new 6-digit verification OTP has been sent to your Gmail.',
      });
    } catch (sendErr) {
      deleteAuthCode(email, purpose);
      throw sendErr;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to resend verification OTP.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidGmailAddress(email)) {
      res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const row = db.prepare(`
      SELECT id, name, email, role, password_hash, password_salt, email_verified, created_at
      FROM users
      WHERE email = ?
    `).get(email) as {
      id: string;
      name: string;
      email: string;
      role: string;
      password_hash: string;
      password_salt: string;
      email_verified: number;
      created_at: string;
    } | undefined;

    if (!row || !verifyPassword(password, row.password_hash, row.password_salt)) {
      res.status(401).json({ error: 'Invalid Gmail address or password.' });
      return;
    }

    if (row.email_verified === 0) {
      const clientIp = getClientIp(req);
      const rateLimit = checkOtpRateLimit(email, 'verify_email', clientIp);

      if (rateLimit.allowed) {
        const { code } = issueAuthCode(email, 'verify_email');
        try {
          const delivery = await sendAuthCodeEmail({
            toEmail: email,
            userName: row.name,
            purpose: 'verify_email',
            code,
            expiresInMinutes: OTP_EXPIRY_MINUTES,
          });
          recordOtpSendAttempt(email, 'verify_email', clientIp);
          res.status(403).json({
            error: 'Please verify your Gmail OTP before signing in. A new 6-digit code was sent.',
            requiresVerification: true,
            email: row.email,
            deliveryMode: delivery.deliveryMode,
            cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
            expiresInMinutes: OTP_EXPIRY_MINUTES,
          });
          return;
        } catch (sendErr) {
          deleteAuthCode(email, 'verify_email');
          throw sendErr;
        }
      }

      res.status(403).json({
        error: 'Please enter the 6-digit verification OTP sent to your Gmail address.',
        requiresVerification: true,
        email: row.email,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
      return;
    }

    const { token } = createSession(row.id);
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to sign in.';
    res.status(500).json({ error: msg });
  }
});

// --- Email OTP Sign-In ---
app.post('/api/auth/request-login-otp', async (req: Request, res: Response) => {
  try {
    const rawEmail = typeof req.body?.email === 'string'
      ? req.body.email
      : typeof req.body?.target === 'string'
        ? req.body.target
        : '';
    const email = rawEmail.trim().toLowerCase();

    if (!isValidGmailAddress(email)) {
      res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
      return;
    }

    const purpose = 'login_email';
    const clientIp = getClientIp(req);
    const rateLimit = checkOtpRateLimit(email, purpose, clientIp);
    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      res.status(429).json({
        error: rateLimit.reason || 'Please wait before requesting another OTP.',
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
      return;
    }

    const userRow = db.prepare(`SELECT id, name, email FROM users WHERE email = ?`).get(email) as
      | { id: string; name: string; email: string }
      | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'No registered account found with this Gmail address.' });
      return;
    }

    const { code } = issueAuthCode(email, purpose);
    try {
      const delivery = await sendAuthCodeEmail({
        toEmail: email,
        userName: userRow.name,
        purpose,
        code,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
      recordOtpSendAttempt(email, purpose, clientIp);

      res.json({
        ok: true,
        email,
        deliveryMode: delivery.deliveryMode,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
        message: `6-digit sign-in OTP sent to ${email}.`,
      });
    } catch (sendErr) {
      deleteAuthCode(email, purpose);
      throw sendErr;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to send sign-in OTP.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/auth/verify-login-otp', (req: Request, res: Response) => {
  const rawEmail = typeof req.body?.email === 'string'
    ? req.body.email
    : typeof req.body?.target === 'string'
      ? req.body.target
      : '';
  const email = rawEmail.trim().toLowerCase();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Please enter the 6-digit OTP.' });
    return;
  }

  if (!isValidGmailAddress(email)) {
    res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
    return;
  }

  const userRow = db.prepare(`
    SELECT id, name, email, role, created_at
    FROM users
    WHERE email = ?
  `).get(email) as
    | { id: string; name: string; email: string; role: string; created_at: string }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const check = verifyAuthCode(email, 'login_email', code);
  if (!check.valid) {
    res.status(400).json({ error: check.reason || 'Invalid or expired OTP.' });
    return;
  }

  db.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).run(userRow.id);

  const { token } = createSession(userRow.id);
  setSessionCookie(req, res, token);

  res.json({
    token,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      createdAt: userRow.created_at,
    },
  });
});

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  try {
    const rawEmail = typeof req.body?.email === 'string'
      ? req.body.email
      : typeof req.body?.target === 'string'
        ? req.body.target
        : '';
    const email = rawEmail.trim().toLowerCase();

    if (!isValidGmailAddress(email)) {
      res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
      return;
    }

    const purpose = 'reset_email';
    const clientIp = getClientIp(req);
    const rateLimit = checkOtpRateLimit(email, purpose, clientIp);
    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      res.status(429).json({
        error: rateLimit.reason || 'Please wait before requesting another password reset OTP.',
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
      return;
    }

    const userRow = db.prepare(`SELECT id, name, email FROM users WHERE email = ?`).get(email) as
      | { id: string; name: string; email: string }
      | undefined;

    let deliveryMode: 'smtp' | undefined;

    if (userRow) {
      const { code } = issueAuthCode(email, purpose);
      try {
        const delivery = await sendAuthCodeEmail({
          toEmail: email,
          userName: userRow.name,
          purpose,
          code,
          expiresInMinutes: OTP_EXPIRY_MINUTES,
        });
        deliveryMode = delivery.deliveryMode;
      } catch (sendErr) {
        deleteAuthCode(email, purpose);
        throw sendErr;
      }
    }

    recordOtpSendAttempt(email, purpose, clientIp);

    res.json({
      ok: true,
      email,
      deliveryMode,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      message: 'If an account exists for this Gmail address, a 6-digit password reset OTP has been sent.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start password reset.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/auth/reset-password', (req: Request, res: Response) => {
  const rawEmail = typeof req.body?.email === 'string'
    ? req.body.email
    : typeof req.body?.target === 'string'
      ? req.body.target
      : '';
  const email = rawEmail.trim().toLowerCase();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!isValidGmailAddress(email)) {
    res.status(400).json({ error: 'Only @gmail.com email addresses are allowed.' });
    return;
  }

  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Please enter the 6-digit reset OTP.' });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const userRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email) as { id: string } | undefined;

  if (!userRow) {
    res.status(400).json({ error: 'Invalid reset OTP or Gmail address.' });
    return;
  }

  const check = verifyAuthCode(email, 'reset_email', code);
  if (!check.valid) {
    res.status(400).json({ error: check.reason || 'Invalid or expired reset OTP.' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  db.prepare(`
    UPDATE users
    SET password_hash = ?, password_salt = ?, email_verified = 1
    WHERE id = ?
  `).run(hash, salt, userRow.id);

  db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userRow.id);

  res.json({
    ok: true,
    message: 'Your password has been updated. You can now sign in with your new password or Email OTP.',
  });
});

app.get('/api/auth/me', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies.briefready_session ?? null;
  }

  if (token) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(token));
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// --- Dashboard Summary ---
app.get('/api/dashboard', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  const projectRows = db.prepare(`
    SELECT
      p.*,
      COUNT(a.id) AS analysis_count,
      MAX(a.created_at) AS last_analyzed_at,
      (
        SELECT a2.result_json
        FROM analyses a2
        WHERE a2.project_id = p.id AND a2.user_id = p.user_id
        ORDER BY a2.created_at DESC
        LIMIT 1
      ) AS latest_result_json
    FROM projects p
    LEFT JOIN analyses a ON a.project_id = p.id
    WHERE p.user_id = ?
    GROUP BY p.id
    ORDER BY p.updated_at DESC
  `).all(userId) as Array<Parameters<typeof mapProjectRow>[0]>;

  const analysisRows = db.prepare(`
    SELECT a.*, p.name AS project_name
    FROM analyses a
    JOIN projects p ON p.id = a.project_id
    WHERE a.user_id = ?
    ORDER BY a.created_at DESC
    LIMIT 20
  `).all(userId) as Array<Parameters<typeof mapAnalysisRow>[0]>;

  const mappedAnalyses = analysisRows.map(mapAnalysisRow);
  let totalConfirmed = 0;
  let totalGapsAndConflicts = 0;
  for (const analysis of mappedAnalyses) {
    totalConfirmed += analysis.result.confirmedRequirements.length;
    totalGapsAndConflicts +=
      analysis.result.ambiguousRequirements.length +
      analysis.result.missingRequirements.length +
      analysis.result.conflictingRequirements.length;
  }

  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM analyses WHERE user_id = ?`).get(userId) as { cnt: number };

  res.json({
    totalProjects: projectRows.length,
    totalAnalyses: countRow.cnt,
    totalConfirmed,
    totalGapsAndConflicts,
    recentProjects: projectRows.map(mapProjectRow),
    recentAnalyses: mappedAnalyses,
  });
});

// --- Projects CRUD ---
app.get('/api/projects', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const rows = db.prepare(`
    SELECT
      p.*,
      COUNT(a.id) AS analysis_count,
      MAX(a.created_at) AS last_analyzed_at,
      (
        SELECT a2.result_json
        FROM analyses a2
        WHERE a2.project_id = p.id AND a2.user_id = p.user_id
        ORDER BY a2.created_at DESC
        LIMIT 1
      ) AS latest_result_json
    FROM projects p
    LEFT JOIN analyses a ON a.project_id = p.id
    WHERE p.user_id = ?
    GROUP BY p.id
    ORDER BY p.updated_at DESC
  `).all(userId) as Array<Parameters<typeof mapProjectRow>[0]>;

  res.json({ projects: rows.map(mapProjectRow) });
});

app.post('/api/projects', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
  const clientOrTeam = typeof req.body?.clientOrTeam === 'string' ? req.body.clientOrTeam.trim().slice(0, 120) : '';

  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'Project name must be between 2 and 120 characters.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO projects (id, user_id, name, description, client_or_team, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'Active', ?, ?)
  `).run(id, userId, name, description, clientOrTeam, now, now);

  const created = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as Parameters<typeof mapProjectRow>[0];
  res.status(201).json({ project: mapProjectRow(created) });
});

app.patch('/api/projects/:id', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const projectId = req.params.id;

  const existing = db.prepare(`SELECT * FROM projects WHERE id = ? AND user_id = ?`).get(projectId, userId) as
    | Parameters<typeof mapProjectRow>[0]
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : existing.description;
  const clientOrTeam = typeof req.body?.clientOrTeam === 'string' ? req.body.clientOrTeam.trim().slice(0, 120) : existing.client_or_team;
  const status = typeof req.body?.status === 'string' && ['Active', 'In Review', 'Ready'].includes(req.body.status)
    ? req.body.status
    : existing.status;

  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'Project name must be between 2 and 120 characters.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE projects
    SET name = ?, description = ?, client_or_team = ?, status = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(name, description, clientOrTeam, status, now, projectId, userId);

  const updated = db.prepare(`
    SELECT
      p.*,
      COUNT(a.id) AS analysis_count,
      MAX(a.created_at) AS last_analyzed_at
    FROM projects p
    LEFT JOIN analyses a ON a.project_id = p.id
    WHERE p.id = ? AND p.user_id = ?
    GROUP BY p.id
  `).get(projectId, userId) as Parameters<typeof mapProjectRow>[0];

  res.json({ project: mapProjectRow(updated) });
});

app.delete('/api/projects/:id', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const projectId = req.params.id;

  const result = db.prepare(`DELETE FROM projects WHERE id = ? AND user_id = ?`).run(projectId, userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  res.json({ ok: true });
});

// --- Analyses Routes ---
app.get('/api/analyses', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;

  const rows = projectId
    ? db.prepare(`
        SELECT a.*, p.name AS project_name
        FROM analyses a
        JOIN projects p ON p.id = a.project_id
        WHERE a.user_id = ? AND a.project_id = ?
        ORDER BY a.created_at DESC
      `).all(userId, projectId)
    : db.prepare(`
        SELECT a.*, p.name AS project_name
        FROM analyses a
        JOIN projects p ON p.id = a.project_id
        WHERE a.user_id = ?
        ORDER BY a.created_at DESC
      `).all(userId);

  res.json({ analyses: (rows as Array<Parameters<typeof mapAnalysisRow>[0]>).map(mapAnalysisRow) });
});

app.post('/api/projects/:id/analyze', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  upload.single('file')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload failed.';
      res.status(400).json({ error: msg });
      return;
    }

    try {
      const userId = req.user!.id;
      const projectId = req.params.id;

      const project = db.prepare(`SELECT * FROM projects WHERE id = ? AND user_id = ?`).get(projectId, userId) as
        | { id: string; name: string; description: string }
        | undefined;

      if (!project) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }

      let fileName = 'requirements-pasted.txt';
      let fileType: 'pdf' | 'txt' | 'text' = 'text';
      let fileSizeBytes = 0;
      let extractedText = '';
      let pdfBuffer: Buffer | undefined;

      if (req.file) {
        const safeBaseName = path.basename(req.file.originalname).replace(/[^\w.\- ()]/g, '_');
        fileName = safeBaseName || 'requirements.txt';
        fileSizeBytes = req.file.size;
        const ext = path.extname(fileName).toLowerCase();

        if (ext === '.pdf') {
          fileType = 'pdf';
          pdfBuffer = req.file.buffer;
          extractedText = await extractTextFromPdfBuffer(req.file.buffer);
        } else {
          fileType = 'txt';
          extractedText = req.file.buffer.toString('utf8').trim();
        }
      } else if (typeof req.body?.rawText === 'string' && req.body.rawText.trim().length > 0) {
        extractedText = req.body.rawText.trim();
        const customTitle = typeof req.body?.documentName === 'string' && req.body.documentName.trim()
          ? req.body.documentName.trim().slice(0, 100)
          : 'Pasted Requirements Specification';
        fileName = customTitle.endsWith('.txt') ? customTitle : `${customTitle}.txt`;
        fileType = 'text';
        fileSizeBytes = Buffer.byteLength(extractedText, 'utf8');
      } else {
        res.status(400).json({ error: 'Please upload a .pdf or .txt file, or paste requirement text.' });
        return;
      }

      if (fileType !== 'pdf' && extractedText.length < 30) {
        res.status(400).json({ error: 'Requirement document is too short to analyze (minimum 30 characters).' });
        return;
      }

      if (fileType === 'pdf' && !pdfBuffer && extractedText.length < 30) {
        res.status(400).json({ error: 'Uploaded PDF appears empty or unreadable.' });
        return;
      }

      const analysisResult = await analyzeRequirementsWithGemini({
        projectName: project.name,
        projectDescription: project.description,
        fileName,
        fileType,
        extractedText,
        pdfBuffer,
      });

      const analysisId = crypto.randomUUID();
      const now = new Date().toISOString();
      const storedSource = extractedText || `[PDF Document: ${fileName}, ${Math.round(fileSizeBytes / 1024)} KB — analyzed directly via multimodal PDF inspection]`;

      db.prepare(`
        INSERT INTO analyses (
          id, project_id, user_id, file_name, file_type, file_size_bytes,
          source_text, result_json, resolved_ids_json, reviewer_notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', '', ?)
      `).run(
        analysisId,
        project.id,
        userId,
        fileName,
        fileType,
        fileSizeBytes,
        storedSource.slice(0, 250000),
        JSON.stringify(analysisResult),
        now
      );

      const newProjectStatus = analysisResult.readinessStatus === 'Ready for Development' ? 'Ready' : 'In Review';
      db.prepare(`UPDATE projects SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
        newProjectStatus,
        now,
        project.id,
        userId
      );

      const inserted = db.prepare(`
        SELECT a.*, p.name AS project_name
        FROM analyses a
        JOIN projects p ON p.id = a.project_id
        WHERE a.id = ?
      `).get(analysisId) as Parameters<typeof mapAnalysisRow>[0];

      res.status(201).json({ analysis: mapAnalysisRow(inserted) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Requirement analysis failed.';
      console.error('Analysis error:', err);
      res.status(500).json({ error: msg });
    }
  });
});

app.patch('/api/analyses/:id', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const analysisId = req.params.id;

  const existing = db.prepare(`SELECT * FROM analyses WHERE id = ? AND user_id = ?`).get(analysisId, userId) as
    | Parameters<typeof mapAnalysisRow>[0]
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }

  let resolvedIdsJson = existing.resolved_ids_json;
  if (Array.isArray(req.body?.resolvedItemIds)) {
    const cleanIds = req.body.resolvedItemIds
      .filter((item: unknown): item is string => typeof item === 'string' && item.length <= 64)
      .slice(0, 200);
    resolvedIdsJson = JSON.stringify(cleanIds);
  }

  const reviewerNotes = typeof req.body?.reviewerNotes === 'string'
    ? req.body.reviewerNotes.slice(0, 5000)
    : existing.reviewer_notes;

  db.prepare(`
    UPDATE analyses
    SET resolved_ids_json = ?, reviewer_notes = ?
    WHERE id = ? AND user_id = ?
  `).run(resolvedIdsJson, reviewerNotes, analysisId, userId);

  const updated = db.prepare(`
    SELECT a.*, p.name AS project_name
    FROM analyses a
    JOIN projects p ON p.id = a.project_id
    WHERE a.id = ?
  `).get(analysisId) as Parameters<typeof mapAnalysisRow>[0];

  res.json({ analysis: mapAnalysisRow(updated) });
});

app.delete('/api/analyses/:id', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const analysisId = req.params.id;

  const result = db.prepare(`DELETE FROM analyses WHERE id = ? AND user_id = ?`).run(analysisId, userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }
  res.json({ ok: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const smtpStatus = getSmtpEnvStatus();
    console.log(
      `BriefReady server running at http://localhost:${PORT} | SMTP configured: ${smtpStatus.configured} (missing: ${smtpStatus.missing.length ? smtpStatus.missing.join(', ') : 'none'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start BriefReady server:', err);
  process.exit(1);
});
