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

  return {
    url:
      viteUrl ||
      nextUrl ||
      readProcessEnv('VITE_SUPABASE_URL') ||
      readProcessEnv('NEXT_PUBLIC_SUPABASE_URL') ||
      readProcessEnv('SUPABASE_URL'),
    anonKey:
      viteAnonKey ||
      vitePublishableKey ||
      viteAnonAlias ||
      nextPublishableKey ||
      readProcessEnv('VITE_SUPABASE_ANON_KEY') ||
      readProcessEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
      readProcessEnv('VITE_SUPABASE_ANON') ||
      readProcessEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
      readProcessEnv('SUPABASE_PUBLISHABLE_KEY') ||
      readProcessEnv('SUPABASE_ANON_KEY'),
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
