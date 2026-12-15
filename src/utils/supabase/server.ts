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

export function resolveServerSupabaseEnv() {
  const supabaseUrl = String(
    process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      ''
  )
    .trim()
    .replace(/\/$/, '');

  const publishableKey = String(
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      ''
  ).trim();

  const secretKey = String(process.env.SUPABASE_SECRET_KEY || '').trim();
  const jwksUrl = String(
    process.env.SUPABASE_JWKS_URL ||
      (supabaseUrl ? `${supabaseUrl}/auth/v1/.well-known/jwks.json` : '')
  ).trim();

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
