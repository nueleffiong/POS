import { createBrowserClient } from '@supabase/ssr';
import { getActiveSupabaseConfig } from '../../lib/supabase';

export const createClient = () => {
  const cfg = getActiveSupabaseConfig();
  if (!cfg) {
    return null;
  }
  return createBrowserClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
};
