import type { NextFunction, Request, Response } from 'express';
import { createClient as createServerSupabaseClient } from './server.ts';

export const createClient = createServerSupabaseClient;

/**
 * Express session-refresh middleware backed by @supabase/ssr.
 * Keeps Supabase Auth cookies refreshed cleanly when Supabase SSR cookies are present.
 */
export async function supabaseSessionRefreshMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieHeader = req.headers.cookie || '';
    if (!cookieHeader.includes('sb-')) {
      next();
      return;
    }

    const supabase = createServerSupabaseClient(req, res);
    if (supabase) {
      await Promise.race([
        supabase.auth.getUser(),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    }
  } catch {
    // Non-fatal: continue request even if cookie refresh fails or times out
  }
  next();
}
