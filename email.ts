import nodemailer from 'nodemailer';

export const REQUIRED_SMTP_KEYS = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
] as const;

export type RequiredSmtpKey = (typeof REQUIRED_SMTP_KEYS)[number];

export interface SmtpEnvStatus {
  configured: boolean;
  portValid: boolean;
  secrets: Record<RequiredSmtpKey, boolean>;
  missing: RequiredSmtpKey[];
}

export interface OtpDeliveryResult {
  deliveryMode: 'smtp';
}

export function getSmtpEnvStatus(): SmtpEnvStatus {
  const secrets = {
    SMTP_HOST: Boolean(process.env.SMTP_HOST?.trim()),
    SMTP_PORT: Boolean(process.env.SMTP_PORT?.trim()),
    SMTP_USER: Boolean(process.env.SMTP_USER?.trim()),
    SMTP_PASS: Boolean(process.env.SMTP_PASS?.trim()),
    SMTP_FROM: Boolean(process.env.SMTP_FROM?.trim()),
  };

  const missing = REQUIRED_SMTP_KEYS.filter((key) => !secrets[key]);
  const rawPort = process.env.SMTP_PORT?.trim() || '';
  const parsedPort = Number(rawPort);
  const portValid =
    secrets.SMTP_PORT &&
    Number.isInteger(parsedPort) &&
    parsedPort > 0 &&
    parsedPort <= 65535;

  return {
    configured: missing.length === 0 && portValid,
    portValid,
    secrets,
    missing,
  };
}

function createBrevoTransporter() {
  const status = getSmtpEnvStatus();
  if (status.missing.length > 0) {
    throw new Error(
      `Email OTP delivery is unavailable: missing SMTP configuration (${status.missing.join(', ')}).`
    );
  }
  if (!status.portValid) {
    throw new Error('Email OTP delivery is unavailable: SMTP_PORT must be a valid TCP port.');
  }

  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT!.trim());
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: {
      user,
      pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

export async function verifySmtpConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  const status = getSmtpEnvStatus();
  if (!status.configured) {
    return {
      configured: false,
      connected: false,
      error:
        status.missing.length > 0
          ? `Missing keys: ${status.missing.join(', ')}`
          : 'Invalid SMTP_PORT',
    };
  }

  try {
    const transporter = createBrevoTransporter();
    await transporter.verify();
    return { configured: true, connected: true };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'SMTP verification failed.',
    };
  }
}

export async function sendAuthCodeEmail(params: {
  toEmail: string;
  userName: string;
  purpose: 'verify_email' | 'login_email' | 'reset_email';
  code: string;
  expiresInMinutes: number;
}): Promise<OtpDeliveryResult> {
  const transporter = createBrevoTransporter();
  const fromAddress = process.env.SMTP_FROM!.trim();

  const subject =
    params.purpose === 'verify_email'
      ? 'BriefReady — Verify your Gmail address'
      : params.purpose === 'login_email'
        ? 'BriefReady — Your sign-in OTP code'
        : 'BriefReady — Password reset OTP code';

  const heading =
    params.purpose === 'verify_email'
      ? 'Verify your Gmail address'
      : params.purpose === 'login_email'
        ? 'Sign in to BriefReady'
        : 'Reset your BriefReady password';

  const intro =
    params.purpose === 'verify_email'
      ? `Hi ${params.userName}, enter the 6-digit verification OTP below to activate your BriefReady workspace.`
      : params.purpose === 'login_email'
        ? `Hi ${params.userName}, enter this one-time 6-digit OTP to sign in to BriefReady.`
        : `Hi ${params.userName}, enter the 6-digit OTP below to set a new password for your BriefReady account.`;

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: params.toEmail,
      subject,
      text: `${intro}\n\nYour 6-digit OTP: ${params.code}\n\nThis code expires in ${params.expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff;">
          <div style="margin-bottom: 16px; font-size: 14px; font-weight: 600; color: #2563eb;">BriefReady</div>
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">${heading}</h2>
          <p style="margin: 0 0 20px; line-height: 1.6; color: #334155;">${intro}</p>
          <div style="background: #f1f5ff; border: 1px solid #c7d2fe; border-radius: 10px; padding: 18px; text-align: center; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #1e293b;">
            ${params.code}
          </div>
          <p style="margin: 18px 0 0; font-size: 13px; color: #64748b;">This OTP expires in ${params.expiresInMinutes} minutes and can only be used once. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'SMTP delivery error';
    throw new Error(`Failed to send verification email via Brevo SMTP: ${detail}`);
  }

  return { deliveryMode: 'smtp' };
}
