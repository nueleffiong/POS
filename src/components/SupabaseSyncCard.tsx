import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CloudUpload, LogOut, RefreshCw } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { describeSupabaseAuthError } from '../lib/supabaseAuth';
import { listUnacked, syncOutbox } from '../lib/outbox';

/**
 * Supabase sign-in + outbox status (Phase 2), mounted in the Offline
 * Sync modal. This is separate from the app's Firebase sign-in, which
 * keeps working exactly as before: this session only authorises
 * process_pos_sale sync to paysync-pos. The owner account is created in
 * the Supabase dashboard (no sign-up here). Signed out = sales stay
 * queued on this device and flush after sign-in.
 */
export const SupabaseSyncCard: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(isSupabaseConfigured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [queued, setQueued] = useState<number | null>(null);

  const refreshQueued = useCallback(async () => {
    try {
      setQueued((await listUnacked()).length);
    } catch {
      setQueued(null);
    }
  }, []);

  useEffect(() => {
    void refreshQueued();
    if (!supabase) return;
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSignedInEmail(data.session?.user.email ?? null);
      setChecking(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedInEmail(session?.user.email ?? null);
      setChecking(false);
      void refreshQueued();
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [refreshQueued]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setError(describeSupabaseAuthError(authError));
      setBusy(false);
      return;
    }
    setPassword('');
    setSignedInEmail(data.user?.email ?? email.trim());
    // Flush anything queued while signed out (worker also kicks on
    // SIGNED_IN; syncOutbox collapses concurrent runs).
    const result = await syncOutbox();
    await refreshQueued();
    setBusy(false);
    setNotice(
      result.acked > 0
        ? `Signed in. ${result.acked} queued sale${result.acked === 1 ? '' : 's'} synced to Supabase.`
        : 'Signed in. New sales will sync to Supabase automatically.',
    );
  };

  const handleSignOut = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    await supabase.auth.signOut();
    setSignedInEmail(null);
    await refreshQueued();
    setBusy(false);
    setNotice('Signed out of Supabase. Sales stay queued on this device until the next sign-in.');
  };

  const handleSyncNow = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await syncOutbox();
    await refreshQueued();
    setBusy(false);
    if (result.skipped === 'no_session') {
      setError('Sign in to Supabase first — queued sales are safe on this device.');
    } else if (result.acked > 0) {
      setNotice(`${result.acked} sale${result.acked === 1 ? '' : 's'} synced to Supabase.`);
    } else if (result.dead > 0) {
      setError(`${result.dead} sale(s) were rejected by Supabase and need review. They are kept, not deleted.`);
    } else {
      setNotice('Nothing waiting to sync.');
    }
  };

  return (
    <div className="px-6 py-3.5 border-b border-[#E4E4E7] bg-white shrink-0" data-testid="supabase-sync-card">
      <div className="flex items-center gap-2 flex-wrap">
        <CloudUpload className="w-4 h-4 text-[#2563EB]" />
        <h3 className="text-sm font-bold tracking-tight text-[#09090B]">Supabase Sales Sync</h3>
        {isSupabaseConfigured && signedInEmail && (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-[#10B981]/[0.08] border-[#10B981]/25 text-[#10B981]">
            <CheckCircle2 className="w-3 h-3" /> Signed in
          </span>
        )}
        {queued !== null && queued > 0 && (
          <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]">
            {queued} queued
          </span>
        )}
      </div>

      {!isSupabaseConfigured ? (
        <p className="text-xs text-zinc-500 mt-1.5">
          Not set up on this device yet — set <span className="font-mono text-[11px]">VITE_SUPABASE_URL</span> and{' '}
          <span className="font-mono text-[11px]">VITE_SUPABASE_ANON_KEY</span> (see SUPABASE_MIGRATION.md).
          Checkout works exactly as before meanwhile.
        </p>
      ) : checking ? (
        <p className="text-xs text-zinc-500 mt-1.5">Checking Supabase sign-in…</p>
      ) : signedInEmail ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-xs text-zinc-600">
            Syncing as <span className="font-semibold text-[#09090B]">{signedInEmail}</span>
            {queued ? ` · ${queued} sale(s) waiting` : ' · queue clear'}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Sync now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] disabled:opacity-50 text-zinc-600 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      ) : (
        <form onSubmit={handleSignIn} className="mt-2">
          <p className="text-xs text-zinc-500">
            Sign in with the owner account created in the Supabase dashboard. Until then, sales stay
            queued safely on this device.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="email"
              required
              autoComplete="username"
              placeholder="Owner email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] outline-none focus:border-[#2563EB]"
            />
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
            >
              {busy ? 'Signing in…' : 'Sign in to Supabase'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="text-xs text-[#E11D48] mt-2" role="alert">{error}</p>}
      {notice && <p className="text-xs text-[#10B981] mt-2">{notice}</p>}
    </div>
  );
};
