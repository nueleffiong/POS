/**
 * Pure helpers for Supabase Auth + outbox sync gating (Phase 2).
 *
 * No imports from supabaseClient/outbox here, so this stays unit-testable
 * and free of import cycles. The rules that matter:
 *
 *  - The outbox worker only attempts the process_pos_sale RPC when
 *    Supabase is configured AND a session exists. Otherwise sales stay
 *    queued locally — no attempts burned, no error spam, no data loss.
 *  - Sign-in (and token refresh / restored session) flushes the queue.
 *  - Sign-out / expiry just pauses; the queue waits for the next sign-in.
 */

export type SyncGateDecision = 'sync' | 'wait_not_configured' | 'wait_sign_in';

export function syncGateDecision(input: {
  configured: boolean;
  hasSession: boolean;
}): SyncGateDecision {
  if (!input.configured) return 'wait_not_configured';
  if (!input.hasSession) return 'wait_sign_in';
  return 'sync';
}

/** Supabase auth events after which queued sales should flush. */
export function shouldFlushOutboxOnAuthEvent(
  event: string,
  hasSession: boolean,
): boolean {
  if (!hasSession) return false;
  return event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION';
}

/** True for unset/placeholder env values that must count as unconfigured. */
export function isPlaceholderEnvValue(value: string | undefined | null): boolean {
  const v = (value ?? '').trim();
  return !v || v.includes('<') || v.toLowerCase().includes('your-');
}

/** Plain-language auth errors for the sign-in card. Never echoes secrets. */
export function describeSupabaseAuthError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error ?? '');
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'That email and password do not match a Supabase account. Check both and try again — the owner account is created in the Supabase dashboard, not in this app.';
  }
  if (msg.includes('email not confirmed')) {
    return 'This account exists but its email is not confirmed yet. In the Supabase dashboard, open Authentication → Users and confirm/auto-confirm the user, then sign in again.';
  }
  if (msg.includes('invalid api key') || msg.includes('no api key')) {
    return 'Supabase rejected the app key. Check VITE_SUPABASE_ANON_KEY holds the anon/publishable key for paysync-pos.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('fetch')) {
    return 'Could not reach Supabase. Check the internet connection and try again — queued sales stay safely on this device meanwhile.';
  }
  if (msg.includes('rate limit') || msg.includes('too many')) {
    return 'Too many sign-in attempts. Wait a few minutes and try again.';
  }
  if (msg.includes('user not found')) {
    return 'No Supabase account with that email. Create the owner user in the Supabase dashboard (Authentication → Users), then sign in here.';
  }
  return raw ? `Sign-in failed: ${raw}` : 'Sign-in failed. Please try again.';
}

export type SupabaseRecoveryUrlState =
  | { kind: 'recovery' }
  | { kind: 'error'; message: string }
  | null;

/**
 * Detect a Supabase password-recovery return in the URL.
 *
 * Dashboard-sent recovery emails redirect to the Site URL with the
 * session in the hash fragment (`#access_token=…&type=recovery`).
 * Links requested from this app add `?supabase_recovery=1` and may
 * return a PKCE `code` instead. Expired links return `error_code`
 * (e.g. `otp_expired`) with a human-readable `error_description`.
 * Only the state is returned — tokens are never copied out of here.
 */
export function parseSupabaseRecoveryUrl(input: {
  hash?: string | null;
  search?: string | null;
}): SupabaseRecoveryUrlState {
  const hash = new URLSearchParams((input.hash ?? '').replace(/^#/, ''));
  const search = new URLSearchParams((input.search ?? '').replace(/^\?/, ''));
  const get = (key: string) => hash.get(key) ?? search.get(key);

  const errorCode = get('error_code') ?? get('error');
  if (errorCode) {
    const description = (get('error_description') ?? '').replace(/\+/g, ' ').trim();
    const expired = /expired|otp/i.test(`${errorCode} ${description}`);
    return {
      kind: 'error',
      message: expired
        ? 'That password reset link has expired or was already used. Request a fresh link below and open it straight away.'
        : description || 'That password reset link could not be used. Request a fresh link below.',
    };
  }

  if (get('type') === 'recovery') return { kind: 'recovery' };
  if (search.get('supabase_recovery') === '1' && (search.get('code') || hash.get('access_token'))) {
    return { kind: 'recovery' };
  }
  // PKCE returns land on the Site URL as a bare `?code=…` with no type
  // marker. This app has no OAuth/magic-link flow, so an auth code here
  // can only be a password-recovery return — show the set-password form
  // instead of silently signing in on the homepage.
  if (search.get('code')) return { kind: 'recovery' };
  return null;
}

/** Validate the new-password pair on the recovery form. */
export function validateRecoveryPasswords(password: string, confirm: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for the new password.';
  if (password !== confirm) return 'The two passwords do not match. Type them again.';
  return null;
}
