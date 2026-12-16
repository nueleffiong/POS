import { createClient } from '@supabase/supabase-js';

const getEnv = (key: string) => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env as any)[key]) {
      return (import.meta.env as any)[key];
    }
  } catch {}
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
  } catch {}
  return '';
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL');
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY');

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null;

export function getSupabaseClient() {
  return supabase;
}

export function getActiveSupabaseConfig() {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return { 
    url: supabaseUrl, 
    anonKey: supabaseAnonKey,
    supabaseUrl,
    supabaseAnonKey 
  };
}

export function getSupabaseEnvDiagnostics() {
  return {
    configured: Boolean(supabaseUrl && supabaseAnonKey),
    url: supabaseUrl,
    urlLoaded: Boolean(supabaseUrl),
    anonKeyLoaded: Boolean(supabaseAnonKey),
  };
}

export function isValidSupabaseApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.includes('supabase.co');
  } catch {
    return false;
  }
}
