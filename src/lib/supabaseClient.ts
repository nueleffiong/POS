import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  isPlaceholderEnvValue,
  parseSupabaseRecoveryUrl,
  type SupabaseRecoveryUrlState,
} from './supabaseAuth';

/**
 * Supabase client (single source of truth for POS data; see
 * SUPABASE_MIGRATION.md).
 *
 * Configuration comes from Vite env vars -- set them in `.env.local`
 * (never commit real values):
 *
 *   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<anon/publishable key>
 *
 * Only the anon/publishable key belongs here. It is safe in the browser
 * because Row Level Security decides what it can reach. The service-role
 * key must NEVER be put in a VITE_* variable: Vite inlines those into the
 * shipped bundle, and service-role bypasses RLS entirely.
 *
 * If the env vars are missing (or still placeholders), `supabase` is null
 * and the app must keep working offline/local-only. Callers that truly
 * cannot proceed without the backend should use getSupabaseClient(),
 * which throws a clear configuration error instead of failing obscurely.
 *
 * Phase 1: checkout enqueues sales to the outbox (src/lib/outbox.ts via
 * src/lib/posSalePayload.ts) and the sync worker starts at app boot.
 * Phase 2: email+password sign-in lives in the Offline Sync modal
 * (src/components/SupabaseSyncCard.tsx); session persists via
 * supabase-js defaults below. Both no-op until these env vars (plus the
 * bootstrap business/branch UUIDs) are set and a session exists.
 */

function readEnv(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)[name]
      : undefined;
  // Treat untouched placeholders as "not configured" rather than letting
  // the client try to talk to https://<project-ref>.supabase.co.
  if (isPlaceholderEnvValue(raw)) return '';
  return (raw ?? '').trim();
}

const supabaseUrl = readEnv('VITE_SUPABASE_URL');
const supabaseAnonKey = readEnv('VITE_SUPABASE_ANON_KEY');

export const isSupabaseConfigured: boolean = Boolean(supabaseUrl && supabaseAnonKey);

/** Non-secret config summary, for diagnostics/settings screens. */
export const supabaseConfig: { url: string | null; configured: boolean } = {
  url: supabaseUrl || null,
  configured: isSupabaseConfigured,
};

/**
 * Recovery state captured BEFORE createClient runs: supabase-js
 * (detectSessionInUrl) consumes and clears the recovery hash while
 * establishing the session, so reading the URL later finds nothing
 * and the user lands on the homepage with no reset form. The global
 * SupabaseRecoveryGate reads this to show the new-password form.
 */
export const initialSupabaseRecovery: SupabaseRecoveryUrlState =
  typeof window !== 'undefined'
    ? parseSupabaseRecoveryUrl({ hash: window.location.hash, search: window.location.search })
    : null;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured: set VITE_SUPABASE_URL and ' +
        'VITE_SUPABASE_ANON_KEY in .env.local (see SUPABASE_MIGRATION.md).',
    );
  }
  return supabase;
}
