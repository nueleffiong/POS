import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || (import.meta as any).env?.VITE_SUPABASE_URL || 'https://vbttpebfcpsetwoxrahx.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || 'sb_publishable_sXhBx5OQTUgDSSDLD0Lu1Q_-WZKE-61';

export const createClient = () =>
  createBrowserClient(
    supabaseUrl,
    supabaseKey,
  );
