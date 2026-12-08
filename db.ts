import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'briefready.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'Product Lead',
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    phone_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    client_or_team TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    source_text TEXT NOT NULL,
    result_json TEXT NOT NULL,
    resolved_ids_json TEXT NOT NULL DEFAULT '[]',
    reviewer_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS otp_rate_limits (
    id TEXT PRIMARY KEY,
    target TEXT NOT NULL,
    purpose TEXT NOT NULL,
    ip TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
  CREATE INDEX IF NOT EXISTS idx_analyses_project_id ON analyses(project_id);
  CREATE INDEX IF NOT EXISTS idx_analyses_user_id ON analyses(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_auth_codes_email_purpose ON auth_codes(email, purpose);
  CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_target_purpose ON otp_rate_limits(target, purpose, created_at);
  CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_ip ON otp_rate_limits(ip, created_at);
`);

// Ensure upgraded columns exist on existing databases
const userColumns = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
if (!userColumns.some((col) => col.name === 'email_verified')) {
  db.exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`);
}
if (!userColumns.some((col) => col.name === 'phone')) {
  db.exec(`ALTER TABLE users ADD COLUMN phone TEXT`);
}
if (!userColumns.some((col) => col.name === 'phone_verified')) {
  db.exec(`ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0`);
}

db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone IS NOT NULL`);

export type OtpPurpose =
  | 'verify_email'
  | 'login_email'
  | 'reset_email';

export function isValidGmailAddress(email: string): boolean {
  return email.length <= 254 && /^[a-z0-9._%+-]+@gmail\.com$/i.test(email);
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash, salt: actualSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const hashBuf = Buffer.from(hash, 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (hashBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(hashBuf, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt, now.toISOString());

  return { token, expiresAt };
}

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_PER_HOUR = 5;
export const OTP_IP_MAX_PER_HOUR = 25;

export function cleanupExpiredSessions(): void {
  const now = new Date().toISOString();
  const rateLimitCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).run(now);
  db.prepare(`DELETE FROM auth_codes WHERE expires_at <= ?`).run(now);
  db.prepare(`DELETE FROM otp_rate_limits WHERE created_at <= ?`).run(rateLimitCutoff);
}

export function checkOtpRateLimit(
  target: string,
  purpose: OtpPurpose,
  clientIp = ''
): { allowed: boolean; retryAfterSeconds: number; reason?: string } {
  const normalizedTarget = target.trim().toLowerCase();
  const nowMs = Date.now();
  const oneHourAgoIso = new Date(nowMs - 60 * 60 * 1000).toISOString();

  // Enforce 60-second cooldown between OTP sends for the same target & purpose
  const latest = db.prepare(`
    SELECT created_at
    FROM otp_rate_limits
    WHERE target = ? AND purpose = ?
    ORDER BY created_at DESC
    LIMIT 1
  `).get(normalizedTarget, purpose) as { created_at: string } | undefined;

  if (latest) {
    const elapsedMs = nowMs - new Date(latest.created_at).getTime();
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        reason: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
      };
    }
  }

  // Enforce hourly cap per recipient & purpose
  const hourlyTargetRows = db.prepare(`
    SELECT created_at
    FROM otp_rate_limits
    WHERE target = ? AND purpose = ? AND created_at > ?
    ORDER BY created_at ASC
  `).all(normalizedTarget, purpose, oneHourAgoIso) as Array<{ created_at: string }>;

  if (hourlyTargetRows.length >= OTP_MAX_PER_HOUR) {
    const oldestMs = new Date(hourlyTargetRows[0].created_at).getTime();
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestMs + 60 * 60 * 1000 - nowMs) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      reason: 'Too many OTP requests for this contact. Please try again later.',
    };
  }

  // Enforce hourly cap per client IP
  if (clientIp) {
    const ipRow = db.prepare(`
      SELECT COUNT(*) AS cnt
      FROM otp_rate_limits
      WHERE ip = ? AND created_at > ?
    `).get(clientIp, oneHourAgoIso) as { cnt: number };

    if (ipRow.cnt >= OTP_IP_MAX_PER_HOUR) {
      return {
        allowed: false,
        retryAfterSeconds: 300,
        reason: 'Too many OTP requests from this network. Please try again in a few minutes.',
      };
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordOtpSendAttempt(
  target: string,
  purpose: OtpPurpose,
  clientIp = ''
): void {
  const normalizedTarget = target.trim().toLowerCase();
  db.prepare(`
    INSERT INTO otp_rate_limits (id, target, purpose, ip, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), normalizedTarget, purpose, clientIp.slice(0, 120), new Date().toISOString());
}

export function issueAuthCode(
  target: string,
  purpose: OtpPurpose
): { code: string; expiresAt: string } {
  const normalizedTarget = target.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashToken(`${purpose}:${normalizedTarget}:${code}`);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  db.prepare(`DELETE FROM auth_codes WHERE email = ? AND purpose = ?`).run(normalizedTarget, purpose);
  db.prepare(`
    INSERT INTO auth_codes (id, email, purpose, code_hash, attempts, expires_at, created_at)
    VALUES (?, ?, ?, ?, 0, ?, ?)
  `).run(crypto.randomUUID(), normalizedTarget, purpose, codeHash, expiresAt, now.toISOString());

  return { code, expiresAt };
}

export function deleteAuthCode(target: string, purpose: OtpPurpose): void {
  db.prepare(`DELETE FROM auth_codes WHERE email = ? AND purpose = ?`).run(
    target.trim().toLowerCase(),
    purpose
  );
}

export function verifyAuthCode(
  target: string,
  purpose: OtpPurpose,
  code: string
): { valid: boolean; reason?: string } {
  const normalizedTarget = target.trim().toLowerCase();
  const cleanedCode = code.trim();

  const record = db.prepare(`
    SELECT id, code_hash, attempts, expires_at
    FROM auth_codes
    WHERE email = ? AND purpose = ?
    ORDER BY created_at DESC
    LIMIT 1
  `).get(normalizedTarget, purpose) as
    | { id: string; code_hash: string; attempts: number; expires_at: string }
    | undefined;

  if (!record) {
    return { valid: false, reason: 'No active OTP found. Please request a new code.' };
  }

  if (record.expires_at <= new Date().toISOString()) {
    db.prepare(`DELETE FROM auth_codes WHERE id = ?`).run(record.id);
    return { valid: false, reason: 'This OTP has expired. Please request a new code.' };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    db.prepare(`DELETE FROM auth_codes WHERE id = ?`).run(record.id);
    return { valid: false, reason: 'Too many invalid attempts. Please request a new OTP.' };
  }

  const candidateHash = hashToken(`${purpose}:${normalizedTarget}:${cleanedCode}`);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(record.code_hash, 'hex');
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matches) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      db.prepare(`DELETE FROM auth_codes WHERE id = ?`).run(record.id);
      return { valid: false, reason: 'Too many invalid attempts. Please request a new OTP.' };
    }
    db.prepare(`UPDATE auth_codes SET attempts = ? WHERE id = ?`).run(nextAttempts, record.id);
    const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
    return {
      valid: false,
      reason: `Invalid 6-digit OTP (${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining).`,
    };
  }

  db.prepare(`DELETE FROM auth_codes WHERE id = ?`).run(record.id);
  return { valid: true };
}
