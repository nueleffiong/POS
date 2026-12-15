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

function readEnvString(key: string): string {
  try {
    const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const fromImportMeta = envMeta?.[key];
    if (fromImportMeta && String(fromImportMeta).trim()) {
      return String(fromImportMeta).trim();
    }
  } catch {
    // ignore
  }
  try {
    if (typeof process !== 'undefined' && process.env?.[key]) {
      return String(process.env[key]).trim();
    }
  } catch {
    // ignore
  }
  return '';
}

function resolveSupabaseConfig(): ActiveSupabaseConfig | null {
  try {
    // Explicitly reference import.meta.env.VITE_SUPABASE_URL and import.meta.env.VITE_SUPABASE_ANON_KEY
    // so Vite & AI Studio surface them in the Environment Variables panel.
    const directViteUrl = String(
      (import.meta as unknown as { env?: Record<string, string | undefined> })?.env
        ?.VITE_SUPABASE_URL || ''
    ).trim();
    const directViteAnonKey = String(
      (import.meta as unknown as { env?: Record<string, string | undefined> })?.env
        ?.VITE_SUPABASE_ANON_KEY || ''
    ).trim();

    const url =
      directViteUrl ||
      readEnvString('VITE_SUPABASE_URL') ||
      readEnvString('NEXT_PUBLIC_SUPABASE_URL') ||
      readEnvString('SUPABASE_URL');

    const anonKey =
      directViteAnonKey ||
      readEnvString('VITE_SUPABASE_ANON_KEY') ||
      readEnvString('VITE_SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('VITE_SUPABASE_ANON') ||
      readEnvString('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('SUPABASE_ANON_KEY');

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
  const urlLoaded = Boolean(
    readEnvString('VITE_SUPABASE_URL') ||
      readEnvString('NEXT_PUBLIC_SUPABASE_URL') ||
      readEnvString('SUPABASE_URL')
  );
  const anonKeyLoaded = Boolean(
    readEnvString('VITE_SUPABASE_ANON_KEY') ||
      readEnvString('VITE_SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('VITE_SUPABASE_ANON') ||
      readEnvString('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('SUPABASE_PUBLISHABLE_KEY') ||
      readEnvString('SUPABASE_ANON_KEY')
  );
  return {
    urlLoaded,
    anonKeyLoaded,
    configured: Boolean(config?.supabaseUrl && config?.supabaseAnonKey),
  };
}
