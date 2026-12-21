import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  confirmPasswordReset,
  signOut as fbSignOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';

import firebaseConfigJson from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType | string;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

const getEnv = (key: string): string => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env as Record<string, string | undefined>)[key]) {
      return String((import.meta.env as Record<string, string | undefined>)[key] || '').trim();
    }
  } catch {
    // non-vite context
  }
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return String(process.env[key] || '').trim();
    }
  } catch {
    // ignore
  }
  return '';
};

function parseViteFirebaseJsonConfig(): Record<string, string> {
  const raw = getEnv('VITE_FIREBASE_CONFIG');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const envJsonConfig = parseViteFirebaseJsonConfig();
const appletJson = (firebaseConfigJson || {}) as Record<string, string>;

const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY') || envJsonConfig.apiKey || appletJson.apiKey || '',
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN') || envJsonConfig.authDomain || appletJson.authDomain || '',
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID') || envJsonConfig.projectId || appletJson.projectId || '',
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET') || envJsonConfig.storageBucket || appletJson.storageBucket || '',
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || envJsonConfig.messagingSenderId || appletJson.messagingSenderId || '',
  appId: getEnv('VITE_FIREBASE_APP_ID') || envJsonConfig.appId || appletJson.appId || '',
};

const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const firestoreDbId =
  getEnv('VITE_FIREBASE_DATABASE_ID') || envJsonConfig.firestoreDatabaseId || appletJson.firestoreDatabaseId || '(default)';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];

function purgeLegacyFirestoreWebStorageKeys(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith('firestore_mutations_') ||
          k.startsWith('firestore_targets_') ||
          k.startsWith('firestore_clients_') ||
          k.startsWith('firestore_online_state_') ||
          k.startsWith('firestore_sequence_number_'))
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage access errors
  }
}

function createFirestoreClient(): Firestore {
  purgeLegacyFirestoreWebStorageKeys();
  // Phase 0: persistent (IndexedDB) cache with the multi-tab manager so
  // queued offline writes and cached reads survive reloads and are shared
  // across tabs on the same terminal, instead of the previous memory-only
  // cache that lost pending writes on refresh. Falls back to the memory
  // cache where IndexedDB is unavailable (SSR/non-browser, blocked storage)
  // or if Firestore was already initialized elsewhere in the page.
  const localCache =
    typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
      ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      : memoryLocalCache();
  try {
    return initializeFirestore(
      app,
      {
        localCache,
        experimentalForceLongPolling: true,
      },
      firestoreDbId
    );
  } catch {
    try {
      return getFirestore(app, firestoreDbId);
    } catch {
      try {
        return initializeFirestore(app, {
          localCache: memoryLocalCache(),
          experimentalForceLongPolling: true,
        });
      } catch {
        return getFirestore(app);
      }
    }
  }
}

export const auth = getAuth(app);
export const db = createFirestoreClient();
export const googleProvider = new GoogleAuthProvider();

export function getFirebaseDb(): Firestore | null {
  return isFirebaseConfigured ? db : null;
}

export function getFirebaseEnvDiagnostics() {
  return {
    configured: isFirebaseConfigured,
    projectId: firebaseConfig.projectId || '',
    databaseId: firestoreDbId,
    source: envJsonConfig.projectId
      ? 'VITE_FIREBASE_CONFIG'
      : getEnv('VITE_FIREBASE_PROJECT_ID')
      ? 'VITE_FIREBASE_*'
      : 'firebase-applet-config.json',
    apiKeyLoaded: Boolean(firebaseConfig.apiKey),
    projectIdLoaded: Boolean(firebaseConfig.projectId),
  };
}

export function buildFirestoreErrorInfo(
  err: unknown,
  operationType: OperationType | string,
  path: string | null
): FirestoreErrorInfo {
  const message = err instanceof Error ? err.message : String(err);
  return {
    error: message,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
}

export function handleFirestoreError(
  err: unknown,
  operation: OperationType | string,
  path: string | null
) {
  const errInfo = buildFirestoreErrorInfo(err, operation, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return { error: errInfo.error, errInfo };
}

export async function testFirestoreConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  if (!isFirebaseConfigured) {
    return { ok: false, latencyMs: 0, message: 'Firebase configuration missing.' };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, latencyMs: Date.now() - start, message: 'Connected to Cloud Firestore (live).' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied' || code === 'not-found') {
      return { ok: true, latencyMs: Date.now() - start, message: 'Connected to Cloud Firestore (rules secured).' };
    }
    return { ok: false, latencyMs: Date.now() - start, message };
  }
}

export async function testFirebaseConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  return testFirestoreConnection();
}

export {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  confirmPasswordReset,
  fbSignOut,
  onAuthStateChanged,
};
export type { FirebaseUser };
