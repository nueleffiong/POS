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
