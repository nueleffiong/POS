import type { Request, Response, NextFunction } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfigJson from '../../firebase-applet-config.json' with { type: 'json' };

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  role?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface AuthRequest extends Request {
  user?: VerifiedFirebaseUser;
}

function getFirebaseAdminAuth() {
  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID ||
    (firebaseConfigJson as { projectId?: string }).projectId ||
    undefined;
  const app = getApps().length ? getApps()[0] : initializeApp(projectId ? { projectId } : undefined);
  return getAuth(app);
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
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      role: typeof decoded.role === 'string' ? decoded.role : 'owner',
      app_metadata: { full_name: decoded.name || decoded.email?.split('@')[0] },
      user_metadata: { name: decoded.name },
    };
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
