import React, { useEffect, useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { MbiteOsLogo } from '../MbiteOsLogo';
import { normalizeAuthEmail } from '../../utils/authPersistenceLogic';
import { isStandaloneStorefrontBootEnabled } from '../../utils/ecosystemLinksLogic';
import {
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Eye,
  EyeOff,
  ShieldAlert,
  KeyRound,
  RefreshCw,
} from 'lucide-react';

type ResetStep =
  | 'request'
  | 'verify_code'
  | 'email_link_sent'
  | 'live_recovery_form'
  | 'reset_success';

export const ForgotPasswordView: React.FC = () => {
  const {
    currentRoute,
    requestPasswordReset,
    resetPassword,
    requestTeamHqPasswordReset,
    resetTeamHqPasswordWithCode,
    verifyFirebaseRecoveryCode,
    completeLiveRecoveryReset,
    navigateTo,
  } = usePaySync();

  const [step, setStep] = useState<ResetStep>('request');
  const [emailInput, setEmailInput] = useState('');
  const [resolvedEmail, setResolvedEmail] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [adminHasRecoveryKey, setAdminHasRecoveryKey] = useState(false);
  const [isAdminResetFlow, setIsAdminResetFlow] = useState(false);
  const [redirectOriginUrl, setRedirectOriginUrl] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live backend recovery parameters (Firebase oobCode or Supabase hash access_token)
  const [liveOobCode, setLiveOobCode] = useState<string | null>(null);
  const [liveAccessToken, setLiveAccessToken] = useState<string | null>(null);
  const [isVerifyingLink, setIsVerifyingLink] = useState(false);

  const isFromMbite =
    isStandaloneStorefrontBootEnabled() ||
    currentRoute.includes('from=mbite') ||
    currentRoute.startsWith('/mbite/forgot-password') ||
    (typeof window !== 'undefined' && window.location.search.includes('from=mbite'));

  const isFromAdmin =
    currentRoute.includes('from=admin') ||
    (typeof window !== 'undefined' && window.location.search.includes('from=admin'));

  const backToLoginRoute = isFromMbite
    ? '/mbite/login'
    : isFromAdmin || isAdminResetFlow
    ? '/admin/login'
    : '/app/login';

  // Detect live recovery links (?mode=resetPassword&oobCode=... or #access_token=...&type=recovery)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search || '');
    const routeQuery = currentRoute.includes('?') ? currentRoute.split('?')[1] : '';
    const routeParams = new URLSearchParams(routeQuery);

    const mode = searchParams.get('mode') || routeParams.get('mode');
    const oobCode = searchParams.get('oobCode') || routeParams.get('oobCode');

    const rawHash = (window.location.hash || '').replace(/^#/, '');
    const hashParams = new URLSearchParams(rawHash);
    const hashType = hashParams.get('type');
    const hashAccessToken = hashParams.get('access_token');

    if (oobCode && (!mode || mode === 'resetPassword')) {
      setLiveOobCode(oobCode);
      setIsVerifyingLink(true);
      setError(null);
      verifyFirebaseRecoveryCode(oobCode)
        .then((res) => {
          if (res.ok) {
            if (res.email) setResolvedEmail(res.email);
            setStep('live_recovery_form');
          } else {
            setError(
              res.error ||
                'This password reset link is invalid or has expired. Request a new reset link below.'
            );
            setLiveOobCode(null);
            setStep('request');
          }
        })
        .finally(() => setIsVerifyingLink(false));
      return;
    }

    if (hashType === 'recovery' && hashAccessToken) {
      setLiveAccessToken(hashAccessToken);
      setStep('live_recovery_form');
    }
  }, [currentRoute]);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const normalized = normalizeAuthEmail(emailInput);
    if (!normalized) {
      setError('Please enter your registered email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isFromAdmin) {
        const adminRes = await requestTeamHqPasswordReset(normalized);
        if (!adminRes.ok) {
          setError(
            adminRes.error ||
              'Access Restricted: Enter superadmin@mbiteos.com or an authorized Team HQ email.'
          );
          return;
        }
        setIsAdminResetFlow(true);
        setAdminHasRecoveryKey(adminRes.hasRecoveryKey);
        setResolvedEmail(adminRes.email || normalized);
        setGeneratedCode(adminRes.verificationCode || null);
        setOtpCode('');
        setNewPassword('');
        setConfirmPassword('');
        setStep('verify_code');
        return;
      }

      const res = await requestPasswordReset(normalized);
      if (!res.ok) {
        setError(
          res.error ||
            'No account found with this email. Check for typos or create a new account.'
        );
        return;
      }

      setIsAdminResetFlow(false);
      setResolvedEmail(res.email || normalized);
      if (res.mode === 'email_link') {
        setRedirectOriginUrl(res.redirectUrl || null);
        setGeneratedCode(null);
        setStep('email_link_sent');
      } else {
        setGeneratedCode(res.verificationCode || null);
        setOtpCode('');
        setNewPassword('');
        setConfirmPassword('');
        setStep('verify_code');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const cleanCode = otpCode.trim();
    if (isFromAdmin || isAdminResetFlow) {
      if (!cleanCode) {
        setError('Enter your Master Recovery Code (e.g. 849205 or MBITE-HQ-...) or 6-digit verification code.');
        return;
      }
    } else if (!/^\d{6}$/.test(cleanCode)) {
      setError('Please enter the 6-digit verification code.');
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

    setIsSubmitting(true);
    try {
      if (isFromAdmin || isAdminResetFlow) {
        const res = await resetTeamHqPasswordWithCode({
          email: resolvedEmail || emailInput,
          recoveryInput: cleanCode,
          newPassword,
        });
        if (!res.ok) {
          setError(res.error || 'Could not reset Team HQ password. Check your code and try again.');
          return;
        }
        setGeneratedCode(null);
        setStep('reset_success');
        return;
      }

      const res = await resetPassword(resolvedEmail || emailInput, newPassword, cleanCode);
      if (!res.ok) {
        setError(res.error || 'Could not reset password. Verify your code and try again.');
        return;
      }
      setGeneratedCode(null);
      setStep('reset_success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteLiveRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completeLiveRecoveryReset({
        oobCode: liveOobCode || undefined,
        accessToken: liveAccessToken || undefined,
        newPassword,
      });
      if (!res.ok) {
        setError(
          res.error || 'Unable to complete password reset. Request a new recovery link.'
        );
        return;
      }
      if (res.email) setResolvedEmail(res.email);
      setStep('reset_success');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] bg-spatial-dots-16 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 mb-4">
        <button
          type="button"
          onClick={() => navigateTo(backToLoginRoute)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-[#09090B] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 text-center">
        <div className="flex items-center justify-center mb-3">
          <MbiteOsLogo size="md" badge="SECURITY" />
        </div>
        <h1 className="text-center text-xl font-bold tracking-[-0.03em] text-[#09090B]">
          {isFromAdmin || isAdminResetFlow
            ? 'Team HQ & Master Super Admin Recovery'
            : 'Reset Account Password'}
        </h1>
        <p className="mt-1 text-center text-xs text-zinc-500">
          {step === 'request' &&
            (isFromAdmin
              ? 'Enter your Master Super Admin email (superadmin@mbiteos.com) or authorized Team HQ email.'
              : 'Enter your registered email address to verify your account and reset your password.')}
          {step === 'verify_code' &&
            (isFromAdmin || isAdminResetFlow
              ? `Enter your Master Recovery Code or 6-digit verification code for ${resolvedEmail || emailInput}.`
              : `Enter the 6-digit verification code issued for ${resolvedEmail || emailInput}.`)}
          {step === 'email_link_sent' &&
            `Password recovery link sent to ${resolvedEmail || emailInput}.`}
          {step === 'live_recovery_form' &&
            `Choose a new password${resolvedEmail ? ` for ${resolvedEmail}` : ''}.`}
          {step === 'reset_success' &&
            'Your password has been updated and is ready for immediate sign-in.'}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 rounded-2xl border border-[#E4E4E7] spatial-card sm:px-8">
          {isVerifyingLink && (
            <div className="py-6 text-center space-y-2">
              <RefreshCw className="w-5 h-5 text-[#2563EB] animate-spin mx-auto" />
              <p className="text-xs font-medium text-zinc-600">
                Verifying password recovery link...
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-xs text-[#E11D48] font-semibold flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!isVerifyingLink && step === 'request' && (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email-input"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Registered Email Address *
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="reset-email-input"
                    data-testid="reset-email-input"
                    type="text"
                    autoComplete="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@company.com"
                    className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] font-medium text-[#09090B]"
                    required
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  data-testid="reset-request-btn"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-60 text-white font-semibold text-xs transition tactile-btn-shadow cursor-pointer"
                >
                  <span>{isSubmitting ? 'Checking account...' : 'Continue Password Reset'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {!isVerifyingLink && step === 'email_link_sent' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-full bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-sm font-bold text-[#09090B]">
                  Check your email inbox
                </h2>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  We sent a password reset link to{' '}
                  <span className="font-mono font-semibold text-[#09090B]">
                    {resolvedEmail}
                  </span>
                  . Open the link in your email to return here and set your new password.
                </p>
                {redirectOriginUrl && (
                  <p className="text-[11px] font-mono text-zinc-400 break-all">
                    Return destination: {redirectOriginUrl}
                  </p>
                )}
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleRequestReset}
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-100 text-[#09090B] text-xs font-semibold cursor-pointer transition"
                >
                  {isSubmitting ? 'Sending...' : 'Resend Recovery Email'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('request');
                  }}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Try a different email address
                </button>
              </div>
            </div>
          )}

          {!isVerifyingLink && step === 'verify_code' && (
            <form onSubmit={handleVerifyAndReset} className="space-y-4">
              {generatedCode && (
                <div
                  data-testid="standalone-reset-code-banner"
                  className="p-3.5 bg-[#2563EB]/[0.07] rounded-xl border border-[#2563EB]/25 text-xs text-[#09090B] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold inline-flex items-center gap-1.5 text-[#2563EB]">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Verification Email Preview</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(generatedCode)}
                      className="px-2.5 py-1 bg-[#2563EB] hover:bg-blue-700 text-white font-semibold rounded-lg text-[11px] cursor-pointer transition"
                    >
                      Auto-fill Code
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-600">
                    Your 6-digit verification code for{' '}
                    <span className="font-mono font-semibold text-[#09090B]">
                      {resolvedEmail}
                    </span>{' '}
                    is{' '}
                    <span
                      data-testid="generated-reset-code"
                      className="font-mono font-bold text-sm tracking-widest text-[#09090B]"
                    >
                      {generatedCode}
                    </span>
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-otp-input"
                  className="block text-xs font-bold text-zinc-700"
                >
                  {isFromAdmin || isAdminResetFlow
                    ? 'Master Recovery Code or 6-Digit Verification Code *'
                    : '6-Digit Verification Code *'}
                </label>
                {isFromAdmin || isAdminResetFlow ? (
                  <>
                    <input
                      id="reset-otp-input"
                      data-testid="reset-otp-input"
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="849205, MBITE-HQ-XXXX-XXXX, or 6-digit code"
                      className="mt-1 block w-full px-3 py-2.5 text-center font-mono tracking-wider text-sm font-bold rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                      required
                    />
                    {adminHasRecoveryKey && (
                      <p className="mt-1 text-[11px] text-zinc-500">
                        You can use either your saved Master Recovery Code or the 6-digit Team HQ verification code above.
                      </p>
                    )}
                  </>
                ) : (
                  <input
                    id="reset-otp-input"
                    data-testid="reset-otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="mt-1 block w-full px-3 py-2.5 text-center font-mono tracking-widest text-lg font-bold rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    required
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="reset-new-password"
                  className="block text-xs font-bold text-zinc-700"
                >
                  New Password *
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="reset-new-password"
                    data-testid="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="block w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Confirm New Password *
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="reset-confirm-password"
                    data-testid="reset-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  data-testid="reset-confirm-btn"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-60 text-white font-semibold text-xs transition tactile-btn-shadow cursor-pointer"
                >
                  <span>{isSubmitting ? 'Updating Password...' : 'Save New Password'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('request');
                  }}
                  className="w-full text-center text-xs font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer"
                >
                  Request a new code or use a different email
                </button>
              </div>
            </form>
          )}

          {!isVerifyingLink && step === 'live_recovery_form' && (
            <form onSubmit={handleCompleteLiveRecovery} className="space-y-4">
              <div>
                <label
                  htmlFor="live-new-password"
                  className="block text-xs font-bold text-zinc-700"
                >
                  New Password *
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="live-new-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="block w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="live-confirm-password"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Confirm New Password *
                </label>
                <div className="mt-1 relative rounded-xl">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="live-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="block w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#E4E4E7] focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] bg-[#F7F7F5] text-[#09090B]"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-60 text-white font-semibold text-xs transition tactile-btn-shadow cursor-pointer"
              >
                <span>{isSubmitting ? 'Saving Password...' : 'Update Password & Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {!isVerifyingLink && step === 'reset_success' && (
            <div className="text-center py-4 space-y-4" data-testid="reset-success-state">
              <div className="w-12 h-12 bg-[#10B981]/15 text-[#10B981] rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">
                  Password Reset Successful
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  You can now sign in{resolvedEmail ? ` as ${resolvedEmail}` : ''} with your new password.
                </p>
              </div>
              <button
                type="button"
                data-testid="reset-proceed-signin-btn"
                onClick={() => navigateTo(backToLoginRoute)}
                className="w-full py-2.5 px-4 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs transition cursor-pointer"
              >
                Proceed to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
