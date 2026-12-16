import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ActiveSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface SupabaseEnvDiagnostics {
  urlLoaded: boolean;
  anonKeyLoaded: boolean;
  configured: boolean;
}

export function isValidSupabaseApiUrl(rawUrl?: string | null): boolean {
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

function deriveSupabaseUrlFromJwtAnonKey(anonKey: string): string {
  const parts = String(anonKey || '').trim().split('.');
  if (parts.length !== 3 || !parts[0].startsWith('eyJ')) return '';
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonStr =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : '';
    if (!jsonStr) return '';
    const payload = JSON.parse(jsonStr) as { ref?: unknown; iss?: unknown };
    const ref = typeof payload.ref === 'string' ? payload.ref.trim() : '';
    if (ref && /^[a-z0-9-]+$/i.test(ref)) {
      return `https://${ref}.supabase.co`;
    }
  } catch {
    // ignore malformed JWT
  }
  return '';
}

function readProcessEnv(key: string): string {
  try {
    if (typeof process !== 'undefined' && process.env?.[key]) {
      return String(process.env[key]).trim();
    }
  } catch {
    // ignore
  }
  return '';
}

function resolveStaticViteEnv() {
  let viteUrl = '';
  let nextUrl = '';
  let viteAnonKey = '';
  let vitePublishableKey = '';
  let viteAnonAlias = '';
  let nextPublishableKey = '';

  try {
    viteUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
    nextUrl = String(import.meta.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    viteAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
    vitePublishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
    viteAnonAlias = String(import.meta.env.VITE_SUPABASE_ANON || '').trim();
    nextPublishableKey = String(import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim();
  } catch {
    // Non-Vite runtime (Node/tsx tests) falls back to process.env below
  }

  const anonKey =
    viteAnonKey ||
    vitePublishableKey ||
    viteAnonAlias ||
    nextPublishableKey ||
    readProcessEnv('VITE_SUPABASE_ANON_KEY') ||
    readProcessEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    readProcessEnv('VITE_SUPABASE_ANON') ||
    readProcessEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    readProcessEnv('SUPABASE_PUBLISHABLE_KEY') ||
    readProcessEnv('SUPABASE_ANON_KEY');

  const urlCandidates = [
    viteUrl,
    nextUrl,
    readProcessEnv('VITE_SUPABASE_URL'),
    readProcessEnv('NEXT_PUBLIC_SUPABASE_URL'),
    readProcessEnv('SUPABASE_URL'),
    deriveSupabaseUrlFromJwtAnonKey(anonKey),
  ];
  const url = urlCandidates.find((candidate) => isValidSupabaseApiUrl(candidate)) || '';

  return {
    url,
    anonKey,
  };
}

function resolveSupabaseConfig(): ActiveSupabaseConfig | null {
  try {
    const { url, anonKey } = resolveStaticViteEnv();
    if (url && anonKey) {
      return {
        supabaseUrl: url.replace(/\/$/, ''),
        supabaseAnonKey: anonKey,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

const config = resolveSupabaseConfig();

let client: SupabaseClient | null = null;
if (config) {
  try {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  } catch {
    client = null;
  }
}

export const supabase = client;

export function hasConfiguredSupabaseEnv(): boolean {
  return Boolean(config?.supabaseUrl && config?.supabaseAnonKey && supabase);
}

export function getActiveSupabaseConfig(): ActiveSupabaseConfig | null {
  return config;
}

export function getSupabaseEnvDiagnostics(): SupabaseEnvDiagnostics {
  const { url, anonKey } = resolveStaticViteEnv();
  return {
    urlLoaded: Boolean(url),
    anonKeyLoaded: Boolean(anonKey),
    configured: Boolean(config?.supabaseUrl && config?.supabaseAnonKey),
  };
}
