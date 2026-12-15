import type { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';
import { resolveServerSupabaseEnv } from '../utils/supabase/server.ts';

export interface VerifiedSupabaseUser {
  uid: string;
  email?: string;
  role?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface AuthRequest extends Request {
  user?: VerifiedSupabaseUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  try {
    const env = resolveServerSupabaseEnv();
    if (!env.supabaseUrl || !env.publishableKey) {
      return res.status(503).json({ error: 'Supabase authentication not configured on server' });
    }
    const client = createClient(env.supabaseUrl, env.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
    req.user = {
      uid: data.user.id,
      email: data.user.email,
      role: data.user.role,
      app_metadata: data.user.app_metadata,
      user_metadata: data.user.user_metadata,
    };
    next();
  } catch (error) {
    console.error('Error verifying Supabase JWT:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
