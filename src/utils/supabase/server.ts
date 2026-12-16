import type { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from '@supabase/ssr';
import {
  createSupabaseContext,
  withSupabase,
  fromSupabaseUrl,
  type WithSupabaseConfig,
} from '@supabase/server';

export interface ServerSupabaseEnvStatus {
  supabaseUrlConfigured: boolean;
  publishableKeyConfigured: boolean;
  secretKeyConfigured: boolean;
  jwksUrlConfigured: boolean;
}

function isValidSupabaseApiUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return true;
    }
    if (parsed.protocol !== 'https:') return false;
    return (
      host.endsWith('.supabase.co') ||
      host.endsWith('.supabase.in') ||
      host.endsWith('.supabase.net')
    );
  } catch {
    return false;
  }
}

export function resolveServerSupabaseEnv() {
  const supabaseUrl =
    [
      process.env.SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.VITE_SUPABASE_URL,
    ]
      .map((v) => String(v || '').trim().replace(/\/$/, ''))
      .find((candidate) => isValidSupabaseApiUrl(candidate)) || '';

  const publishableKey =
    [
      process.env.SUPABASE_PUBLISHABLE_KEY,
      process.env.VITE_SUPABASE_ANON_KEY,
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      process.env.SUPABASE_ANON_KEY,
    ]
      .map((v) => String(v || '').trim())
      .find(Boolean) || '';

  const secretKey = String(process.env.SUPABASE_SECRET_KEY || '').trim();
  const jwksUrlCandidate = String(process.env.SUPABASE_JWKS_URL || '').trim();
  const jwksUrl = isValidSupabaseApiUrl(jwksUrlCandidate)
    ? jwksUrlCandidate
    : supabaseUrl
    ? `${supabaseUrl}/auth/v1/.well-known/jwks.json`
    : '';

  return {
    supabaseUrl,
    publishableKey,
    secretKey,
    jwksUrl,
  };
}

export function getServerSupabaseEnvStatus(): ServerSupabaseEnvStatus {
  const env = resolveServerSupabaseEnv();
  return {
    supabaseUrlConfigured: Boolean(env.supabaseUrl),
    publishableKeyConfigured: Boolean(env.publishableKey),
    secretKeyConfigured: Boolean(env.secretKey),
    jwksUrlConfigured: Boolean(env.jwksUrl),
  };
}

export function createClient(req: ExpressRequest, res: ExpressResponse) {
  const env = resolveServerSupabaseEnv();
  if (!env.supabaseUrl || !env.publishableKey) {
    return null;
  }

  return createServerClient(env.supabaseUrl, env.publishableKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(req.headers.cookie ?? '');
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          res.appendHeader('Set-Cookie', serializeCookieHeader(name, value, options));
        });
      },
    },
  });
}

export async function createRequestSupabaseContext(
  request: Request,
  options: WithSupabaseConfig = { auth: 'user' }
) {
  const env = resolveServerSupabaseEnv();
  return createSupabaseContext(request, {
    ...options,
    env: options.env ?? {
      ...(env.supabaseUrl ? { url: env.supabaseUrl } : {}),
      ...(env.publishableKey ? { publishableKeys: { default: env.publishableKey } } : {}),
      ...(env.secretKey ? { secretKeys: { default: env.secretKey } } : {}),
      ...(env.jwksUrl ? { jwksUrl: env.jwksUrl } : {}),
    },
  });
}

export { createSupabaseContext, withSupabase, fromSupabaseUrl };
