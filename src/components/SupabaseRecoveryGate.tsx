import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { initialSupabaseRecovery, isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { describeSupabaseAuthError, validateRecoveryPasswords } from '../lib/supabaseAuth';
import { syncOutbox } from '../lib/outbox';

/**
 * Global Supabase password-recovery gate.
 *
 * Recovery emails redirect to the Site URL (the homepage) with the
 * session in the hash. Without this gate the app silently signed the
 * owner in and showed the landing page — no way to set a new
 * password. This overlay intercepts that return wherever it lands:
 * set a new password (updateUser on the recovery session), flush the
 * queued sales, then continue into the app already signed in.
 * Expired links get a fresh-link request form instead of a dead end.
 */
type GateState =
  | { kind: 'hidden' }
  | { kind: 'form'; email: string | null }
  | { kind: 'error'; message: string }
  | { kind: 'done'; synced: number };

function cleanRecoveryUrl() {
  try {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.delete('supabase_recovery');
    url.searchParams.delete('code');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  } catch {
    // URL cleanup is cosmetic; never block recovery on it.
  }
}

export const SupabaseRecoveryGate: React.FC = () => {
  const [gate, setGate] = useState<GateState>(() => {
    if (!initialSupabaseRecovery) return { kind: 'hidden' };
    if (initialSupabaseRecovery.kind === 'error') {
      return { kind: 'error', message: initialSupabaseRecovery.message };
    }
    return { kind: 'form', email: null };
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    const showForm = (email: string | null) => {
      if (!mounted) return;
      setGate((prev) => (prev.kind === 'done' ? prev : { kind: 'form', email }));
      cleanRecoveryUrl();
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') showForm(session?.user.email ?? null);
    });

    if (initialSupabaseRecovery?.kind === 'recovery') {
      // detectSessionInUrl establishes the recovery session async;
      // confirm it exists, otherwise the link was spent/expired.
      void supabase.auth.getSession().then(({ data: sessionData }) => {
        if (!mounted) return;
        if (sessionData.session) {
          showForm(sessionData.session.user.email ?? null);
        } else {
          setGate({
            kind: 'error',
            message:
              'That password reset link has expired or was already used. Request a fresh link below and open it straight away.',
          });
          cleanRecoveryUrl();
        }
      });
    } else if (initialSupabaseRecovery?.kind === 'error') {
      cleanRecoveryUrl();
    }

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  if (gate.kind === 'hidden') return null;

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    const problem = validateRecoveryPasswords(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(describeSupabaseAuthError(updateError));
      setBusy(false);
      return;
    }
    setPassword('');
    setConfirm('');
    // Signed in on the recovery session: flush queued sales now.
    const result = await syncOutbox().catch(() => ({ acked: 0 }));
    setBusy(false);
    setGate({ kind: 'done', synced: result.acked });
  };

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(resendEmail.trim(), {
      redirectTo: `${window.location.origin}/?supabase_recovery=1`,
    });
    setBusy(false);
    if (resetError) {
      setError(describeSupabaseAuthError(resetError));
      return;
    }
    setNotice('Fresh reset link sent. Open the newest email and tap the link straight away.');
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] outline-none focus:border-[#2563EB]';
  const buttonClass =
    'w-full px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer';

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reset Supabase password"
      data-testid="supabase-recovery-gate"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold tracking-tight text-[#09090B]">
            {gate.kind === 'done' ? 'Password updated' : 'Set a new Supabase password'}
          </h2>
        </div>

        {!isSupabaseConfigured ? (
          <p className="text-sm text-[#E11D48] mt-3" role="alert">
            Supabase is not configured on this deployment, so the reset link cannot be completed
            here. Queued sales stay safely on this device.
          </p>
        ) : gate.kind === 'done' ? (
          <>
            <p className="text-sm text-zinc-600 mt-3 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
              <span>
                You are signed in to Supabase sales sync.
                {gate.synced > 0
                  ? ` ${gate.synced} queued sale${gate.synced === 1 ? '' : 's'} synced.`
                  : ' Open Offline Receipt Outbox & Cloud Sync and tap Sync now to flush any queued sales.'}
              </span>
            </p>
            <button
              type="button"
              className={`${buttonClass} mt-5`}
              onClick={() => setGate({ kind: 'hidden' })}
            >
              Continue to MbiteOS
            </button>
          </>
        ) : gate.kind === 'form' ? (
          <form onSubmit={handleSetPassword} className="mt-3">
            <p className="text-sm text-zinc-600">
              {gate.email ? (
                <>
                  Resetting the password for{' '}
                  <span className="font-semibold text-[#09090B]">{gate.email}</span>.{' '}
                </>
              ) : null}
              Choose a new password for Supabase sales sync. Queued sales stay on this device and
              sync once you finish.
            </p>
            <div className="mt-4 space-y-2.5">
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="New password (8+ characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputClass}
              />
            </div>
            {error && (
              <p className="text-xs text-[#E11D48] mt-3" role="alert">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={`${buttonClass} mt-4`}>
              {busy ? 'Saving…' : 'Set new password & sync'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResend} className="mt-3">
            <p className="text-sm text-zinc-600">{gate.message}</p>
            <div className="mt-4">
              <input
                type="email"
                required
                autoComplete="username"
                placeholder="Owner email"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            {error && (
              <p className="text-xs text-[#E11D48] mt-3" role="alert">
                {error}
              </p>
            )}
            {notice && <p className="text-xs text-[#10B981] mt-3">{notice}</p>}
            <button type="submit" disabled={busy} className={`${buttonClass} mt-4`}>
              {busy ? 'Sending…' : 'Email me a fresh reset link'}
            </button>
            <button
              type="button"
              className="w-full mt-2 px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer"
              onClick={() => setGate({ kind: 'hidden' })}
            >
              Close
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
