import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ActiveSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function resolveSupabaseConfig(): ActiveSupabaseConfig | null {
  try {
    const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const url = String(
      envMeta?.VITE_SUPABASE_URL ||
        (typeof process !== 'undefined' ? process.env.VITE_SUPABASE_URL : '') ||
        ''
    ).trim();
    const anonKey = String(
      envMeta?.VITE_SUPABASE_ANON_KEY ||
        envMeta?.VITE_SUPABASE_ANON ||
        envMeta?.SUPABASE_ANON_KEY ||
        (typeof process !== 'undefined'
          ? process.env.VITE_SUPABASE_ANON_KEY ||
            process.env.VITE_SUPABASE_ANON ||
            process.env.SUPABASE_ANON_KEY
          : '') ||
        ''
    ).trim();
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
