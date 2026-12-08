import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  HelpCircle,
  KeyRound,
  Layers,
  LogIn,
  Mail,
  MailCheck,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { ApiError, api } from '../lib/api.ts';
import type { User } from '../types.ts';

interface AuthViewProps {
  onSuccess: (user: User) => void;
}

type PageStage = 'intro' | 'choose' | 'form';
type AuthMode = 'login' | 'otp-login' | 'register' | 'verify' | 'forgot' | 'reset';

function isGmail(email: string): boolean {
  return /^[a-z0-9._%+-]+@gmail\.com$/i.test(email.trim());
}

export function AuthView({ onSuccess }: AuthViewProps) {
  const [stage, setStage] = useState<PageStage>('intro');
  const [secondsLeft, setSecondsLeft] = useState(5);

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState('Product Lead');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [otpEmail, setOtpEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [code, setCode] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [resendCooldown, setResendCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (stage !== 'intro') return;

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timeoutId = window.setTimeout(() => {
      setStage('choose');
    }, 5000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [stage]);

  useEffect(() => {
    if (resendCooldown <= 0) return;

    const intervalId = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [resendCooldown]);

  function resetMessages() {
    setError(null);
    setNotice(null);
  }

  function openAuthMethod(nextMode: AuthMode) {
    setMode(nextMode);
    setOtpSent(false);
    setCode('');
    setResendCooldown(0);
    resetMessages();
    setStage('form');
  }

  async function handleLoginOrRegister(e: FormEvent) {
    e.preventDefault();
    resetMessages();

    const trimmedEmail = email.trim().toLowerCase();
    if (!isGmail(trimmedEmail)) {
      setError('Only @gmail.com email addresses are allowed.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({
          name,
          email: trimmedEmail,
          password,
          role,
        });
        const targetEmail = res.email || trimmedEmail;
        setEmail(trimmedEmail);
        setOtpEmail(targetEmail);
        setCode('');
        setResendCooldown(res.cooldownSeconds ?? 60);
        setNotice(res.message || `6-digit OTP sent to ${targetEmail}.`);
        setMode('verify');
      } else {
        const res = await api.login({ email: trimmedEmail, password });
        onSuccess(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError && err.requiresVerification) {
        const targetEmail = err.email || trimmedEmail;
        setEmail(targetEmail);
        setOtpEmail(targetEmail);
        setCode('');
        setResendCooldown(err.retryAfterSeconds ?? err.cooldownSeconds ?? 60);
        setNotice(err.message);
        setMode('verify');
      } else {
        if (err instanceof ApiError && err.retryAfterSeconds) {
          setResendCooldown(err.retryAfterSeconds);
        }
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyRegistrationOtp(e: FormEvent) {
    e.preventDefault();
    resetMessages();

    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit verification OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.verifyOtp({
        email: otpEmail,
        code: code.trim(),
      });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (resendCooldown > 0) return;
    resetMessages();
    setLoading(true);
    try {
      const res = await api.resendVerification({
        email: otpEmail,
      });
      setResendCooldown(res.cooldownSeconds ?? 60);
      setNotice(res.message || 'A new 6-digit OTP has been sent to your Gmail.');
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Unable to resend OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestLoginOtp(e?: FormEvent) {
    if (e) e.preventDefault();
    if (otpSent && resendCooldown > 0) return;
    resetMessages();

    const targetEmail = (otpSent ? otpEmail : email).trim().toLowerCase();
    if (!isGmail(targetEmail)) {
      setError('Only @gmail.com email addresses are allowed.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.requestLoginOtp({ email: targetEmail });
      setOtpEmail(targetEmail);
      setCode('');
      setOtpSent(true);
      setResendCooldown(res.cooldownSeconds ?? 60);
      setNotice(res.message || `6-digit sign-in OTP sent to ${targetEmail}.`);
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Unable to send sign-in OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLoginOtp(e: FormEvent) {
    e.preventDefault();
    resetMessages();

    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.verifyLoginOtp({
        email: otpEmail,
        code: code.trim(),
      });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotRequest(e?: FormEvent) {
    if (e) e.preventDefault();
    if (mode === 'reset' && resendCooldown > 0) return;
    resetMessages();

    const targetEmail = (mode === 'reset' ? otpEmail : email).trim().toLowerCase();
    if (!isGmail(targetEmail)) {
      setError('Only @gmail.com email addresses are allowed.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.forgotPassword({ email: targetEmail });
      setOtpEmail(targetEmail);
      setCode('');
      setNewPassword('');
      setConfirmPassword('');
      setResendCooldown(res.cooldownSeconds ?? 60);
      setNotice(res.message || 'If an account exists, a 6-digit password reset OTP has been sent.');
      setMode('reset');
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Unable to send reset OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    resetMessages();

    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit reset OTP.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.resetPassword({
        email: otpEmail,
        code: code.trim(),
        newPassword,
      });
      setResendCooldown(0);
      setPassword('');
      setCode('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(res.message);
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  // Stage 1: Main page intro shown for 5 seconds, then automatically removed
  if (stage === 'intro') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-violet-950 text-white px-6 py-10 sm:px-12 lg:px-16 flex flex-col justify-between">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
              <Layers className="w-5 h-5 text-violet-200" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-white">
              BriefReady
            </span>
          </div>

          <button
            type="button"
            onClick={() => setStage('choose')}
            className="inline-flex items-center gap-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </header>

        <main className="max-w-5xl w-full mx-auto my-auto py-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-violet-200">
              Pre-Development Requirements Intelligence
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-5xl font-semibold tracking-tight leading-tight text-white [text-wrap:balance]">
              Verify software requirements before the first sprint begins.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-blue-100/90 leading-relaxed">
              Upload PDF or TXT product specifications and let BriefReady surface confirmed scope,
              ambiguous phrasing, missing edge cases, and contradicting rules in one structured audit.
            </p>
          </div>

          <div className="mt-10 bg-white/[0.07] border border-white/15 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSearch className="w-4 h-4 text-blue-200 shrink-0" />
                <span className="text-sm font-medium text-white truncate">
                  Customer_Billing_PRD_v2.pdf
                </span>
              </div>
              <span className="text-xs font-mono text-violet-200 whitespace-nowrap shrink-0 tabular-nums">
                4 audit categories
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-lg bg-white/[0.06] border border-white/10 p-3.5">
                <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Confirmed Scope</span>
                </div>
                <p className="mt-1.5 text-xs text-blue-100/80 leading-relaxed">
                  Clear functional rules paired with testable acceptance criteria.
                </p>
              </div>

              <div className="rounded-lg bg-white/[0.06] border border-white/10 p-3.5">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-medium">
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Unclear / Ambiguous</span>
                </div>
                <p className="mt-1.5 text-xs text-blue-100/80 leading-relaxed">
                  Vague expectations converted into stakeholder questions.
                </p>
              </div>

              <div className="rounded-lg bg-white/[0.06] border border-white/10 p-3.5">
                <div className="flex items-center gap-2 text-violet-200 text-xs font-medium">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Missing Requirements</span>
                </div>
                <p className="mt-1.5 text-xs text-blue-100/80 leading-relaxed">
                  Security, error states, and compliance gaps caught early.
                </p>
              </div>

              <div className="rounded-lg bg-white/[0.06] border border-white/10 p-3.5">
                <div className="flex items-center gap-2 text-rose-300 text-xs font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Conflicting Rules</span>
                </div>
                <p className="mt-1.5 text-xs text-blue-100/80 leading-relaxed">
                  Contradictory permissions or policies flagged side by side.
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="max-w-5xl w-full mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/10 text-xs text-blue-200/80">
          <span>Built for engineering leads, product managers, and business analysts.</span>
          <span className="font-mono tabular-nums">
            Proceeding to Sign In / Sign Up in {secondsLeft}s
          </span>
        </footer>
      </div>
    );
  }

  // Stage 2: Clean prompt after 5 seconds asking whether already registered (Sign In, Email OTP Sign In, or Sign Up)
  if (stage === 'choose') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-violet-50/60 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-sm p-8 sm:p-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-slate-900">
              BriefReady
            </span>
          </div>

          <div className="mt-8">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight [text-wrap:balance]">
              Already registered?
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Sign in with your Gmail password or one-time Email OTP, or create a new verified
              Gmail account.
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => openAuthMethod('login')}
              className="group text-left rounded-xl border border-blue-200 bg-blue-50/50 hover:bg-blue-600 hover:border-blue-600 p-5 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-600 text-white group-hover:bg-white group-hover:text-blue-700 flex items-center justify-center transition-colors">
                <LogIn className="w-5 h-5" />
              </div>
              <p className="mt-4 font-display text-base font-semibold text-slate-900 group-hover:text-white transition-colors">
                Sign In
              </p>
              <p className="mt-1 text-xs text-slate-600 group-hover:text-blue-100 transition-colors leading-relaxed">
                Sign in with your @gmail.com password or Email OTP
              </p>
            </button>

            <button
              type="button"
              onClick={() => openAuthMethod('register')}
              className="group text-left rounded-xl border border-violet-200 bg-violet-50/50 hover:bg-violet-600 hover:border-violet-600 p-5 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-violet-600 text-white group-hover:bg-white group-hover:text-violet-700 flex items-center justify-center transition-colors">
                <UserPlus className="w-5 h-5" />
              </div>
              <p className="mt-4 font-display text-base font-semibold text-slate-900 group-hover:text-white transition-colors">
                Sign Up
              </p>
              <p className="mt-1 text-xs text-slate-600 group-hover:text-violet-100 transition-colors leading-relaxed">
                Register &amp; verify your Gmail address via Email OTP
              </p>
            </button>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => openAuthMethod('otp-login')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 px-4 py-3 text-xs font-medium text-slate-700 flex items-center justify-between transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Mail className="w-4 h-4 text-violet-600" />
                <span>Sign in with Email OTP (no password needed)</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => openAuthMethod('forgot')}
              className="font-medium text-blue-600 hover:text-blue-700 hover:underline"
            >
              Forgot password?
            </button>
            <span className="text-slate-400">Gmail-only with Email OTP</span>
          </div>
        </div>
      </div>
    );
  }

  // Stage 3: Focused Auth Methods (Password Sign In, Email OTP Sign In, Sign Up, Verify OTP, Forgot/Reset Password)
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-violet-50/60 flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-sm p-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900">
              BriefReady
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setResendCooldown(0);
              setOtpSent(false);
              resetMessages();
              setStage('choose');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Options</span>
          </button>
        </div>

        {(mode === 'login' || mode === 'otp-login' || mode === 'register') && (
          <div className="mt-6 flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => openAuthMethod('login')}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => openAuthMethod('otp-login')}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'otp-login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Email OTP
            </button>
            <button
              type="button"
              onClick={() => openAuthMethod('register')}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Header Copy */}
        <div className="mt-6">
          {mode === 'login' && (
            <>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Sign in to BriefReady
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter your <span className="font-medium text-slate-800">@gmail.com</span> address and password.
              </p>
            </>
          )}
          {mode === 'otp-login' && (
            <>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Sign in with Email OTP
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Receive a one-time 6-digit verification code at your registered Gmail address.
              </p>
            </>
          )}
          {mode === 'register' && (
            <>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Create your account
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Register with your <span className="font-medium text-slate-800">@gmail.com</span> address and verify via Email OTP.
              </p>
            </>
          )}
          {mode === 'verify' && (
            <>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center mb-3">
                <MailCheck className="w-5 h-5 text-blue-600" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Verify your Gmail OTP
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter the 6-digit OTP sent to <span className="font-medium text-slate-900">{otpEmail}</span>.
              </p>
            </>
          )}
          {mode === 'forgot' && (
            <>
              <div className="w-10 h-10 rounded-lg bg-violet-50 border border-violet-200 flex items-center justify-center mb-3">
                <KeyRound className="w-5 h-5 text-violet-600" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Reset your password
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Receive a 6-digit password reset OTP at your registered Gmail address.
              </p>
            </>
          )}
          {mode === 'reset' && (
            <>
              <div className="w-10 h-10 rounded-lg bg-violet-50 border border-violet-200 flex items-center justify-center mb-3">
                <KeyRound className="w-5 h-5 text-violet-600" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
                Choose a new password
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter the 6-digit OTP sent to <span className="font-medium text-slate-900">{otpEmail}</span> and set your new password.
              </p>
            </>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900 flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* Password Sign In / Sign Up Form */}
        {(mode === 'login' || mode === 'register') && (
          <form onSubmit={handleLoginOrRegister} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="auth-role" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Team Role
                  </label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="Product Lead">Product Lead</option>
                    <option value="Engineering Manager">Engineering Manager</option>
                    <option value="Software Architect">Software Architect</option>
                    <option value="Business Analyst">Business Analyst</option>
                    <option value="QA Lead">QA Lead</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Gmail Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="mt-1 text-xs text-slate-500">
                Only <span className="font-mono">@gmail.com</span> accounts are accepted.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => openAuthMethod('forgot')}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 min-h-[44px]"
            >
              <span>
                {loading
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Sending OTP...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Sign Up & Send Email OTP'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Passwordless Email OTP Sign-In */}
        {mode === 'otp-login' && (
          <div className="mt-6 space-y-4">
            {!otpSent ? (
              <form onSubmit={handleRequestLoginOtp} className="space-y-4">
                <div>
                  <label htmlFor="otp-login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Registered Gmail Address
                  </label>
                  <input
                    id="otp-login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Only <span className="font-mono">@gmail.com</span> accounts are accepted.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[44px]"
                >
                  <span>{loading ? 'Sending OTP...' : 'Send Email OTP'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                <div>
                  <label htmlFor="otp-login-code" className="block text-sm font-medium text-slate-700 mb-1.5">
                    6-Digit OTP for {otpEmail}
                  </label>
                  <input
                    id="otp-login-code"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    Code expires in 10 minutes. Check your Gmail inbox (or spam folder).
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[44px]"
                >
                  <span>{loading ? 'Verifying...' : 'Verify OTP & Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => handleRequestLoginOtp()}
                    className="font-medium text-blue-600 hover:text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline tabular-nums"
                  >
                    {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setCode('');
                      setResendCooldown(0);
                      resetMessages();
                    }}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Change Gmail
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Registration OTP Verification Form */}
        {mode === 'verify' && (
          <form onSubmit={handleVerifyRegistrationOtp} className="mt-6 space-y-4">
            <div>
              <label htmlFor="verify-code" className="block text-sm font-medium text-slate-700 mb-1.5">
                6-Digit Verification OTP
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Code expires in 10 minutes. Check your Gmail inbox (or spam folder).
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[44px]"
            >
              <span>{loading ? 'Verifying...' : 'Verify OTP & Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={handleResendVerification}
                className="font-medium text-blue-600 hover:text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline tabular-nums"
              >
                {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
              </button>
              <button
                type="button"
                onClick={() => openAuthMethod('login')}
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </div>
          </form>
        )}

        {/* Forgot Password Form (Step 1: Email OTP) */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotRequest} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Registered Gmail Address
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="mt-1 text-xs text-slate-500">
                Only <span className="font-mono">@gmail.com</span> accounts are accepted.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[44px]"
            >
              <span>{loading ? 'Sending reset OTP...' : 'Send Password Reset OTP'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => openAuthMethod('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </div>
          </form>
        )}

        {/* Reset Password Form (Step 2) */}
        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reset-code" className="block text-sm font-medium text-slate-700 mb-1.5">
                6-Digit Reset OTP
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="reset-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                New Password
              </label>
              <input
                id="reset-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm" className="block text-sm font-medium text-slate-700 mb-1.5">
                Confirm New Password
              </label>
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 px-5 py-2.5 text-sm font-medium text-white transition-colors min-h-[44px]"
            >
              <span>{loading ? 'Updating password...' : 'Update Password'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={() => handleForgotRequest()}
                className="font-medium text-blue-600 hover:text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline tabular-nums"
              >
                {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
              </button>
              <button
                type="button"
                onClick={() => openAuthMethod('login')}
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
