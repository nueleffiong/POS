import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

export interface ActiveFirebaseConfig extends FirebaseOptions {
  projectId: string;
  firestoreDatabaseId?: string;
}

function resolveActiveFirebaseConfig(): ActiveFirebaseConfig {
  const guaranteedConfig: ActiveFirebaseConfig = {
    apiKey: 'AIzaSyDDvg4ehLmJFRgBZlRb7K0-jVO3iwFABHU',
    authDomain: 'concise-theorem-m61jg.firebaseapp.com',
    projectId: 'concise-theorem-m61jg',
    storageBucket: 'concise-theorem-m61jg.firebasestorage.app',
    messagingSenderId: '7036024637',
    appId: '1:7036024637:web:8d56f87e78b80dd0d8f754',
    firestoreDatabaseId: 'ai-studio-settleflownigeri-a9d6d264-4579-4fb5-b868-932796fe59ac',
  };
  try {
    const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const rawEnv = envMeta?.VITE_FIREBASE_CONFIG;
    if (rawEnv && rawEnv.trim().startsWith('{')) {
      const parsed = JSON.parse(rawEnv) as Partial<ActiveFirebaseConfig>;
      if (parsed.projectId && parsed.apiKey) {
        return {
          ...guaranteedConfig,
          ...parsed,
          projectId: parsed.projectId,
        };
      }
    }
    const envApiKey = envMeta?.VITE_FIREBASE_API_KEY;
    const envProjectId = envMeta?.VITE_FIREBASE_PROJECT_ID;
    if (envApiKey && envProjectId) {
      return {
        ...guaranteedConfig,
        apiKey: envApiKey,
        projectId: envProjectId,
        authDomain: envMeta?.VITE_FIREBASE_AUTH_DOMAIN || `${envProjectId}.firebaseapp.com`,
        storageBucket: envMeta?.VITE_FIREBASE_STORAGE_BUCKET || `${envProjectId}.firebasestorage.app`,
        firestoreDatabaseId: envMeta?.VITE_FIREBASE_FIRESTORE_DATABASE_ID || guaranteedConfig.firestoreDatabaseId,
      };
    }
  } catch {
    // Fall back to guaranteed provisioned config
  }
  return guaranteedConfig;
}

const activeConfig = resolveActiveFirebaseConfig();

const app = getApps().length > 0 ? getApp() : initializeApp(activeConfig);

export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

let resolvedDb: Firestore;
try {
  resolvedDb = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  }, activeConfig.firestoreDatabaseId || undefined);
} catch {
  resolvedDb = activeConfig.firestoreDatabaseId
    ? getFirestore(app, activeConfig.firestoreDatabaseId)
    : getFirestore(app);
}

export const db: Firestore = resolvedDb;

export function getActiveFirebaseConfig(): ActiveFirebaseConfig {
  return activeConfig;
}

export function hasConfiguredFirebaseEnv(): boolean {
  return Boolean(activeConfig?.projectId && activeConfig?.apiKey);
}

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
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  ok: boolean;
  offline: boolean;
  message: string;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {
      ok: true,
      offline: false,
      latencyMs: Date.now() - startedAt,
      message: `Connected to Firestore (${activeConfig.projectId}).`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const offline =
      msg.toLowerCase().includes('the client is offline') ||
      msg.toLowerCase().includes('network') ||
      msg.toLowerCase().includes('unavailable');
    if (offline) {
      return {
        ok: false,
        offline: true,
        latencyMs: Date.now() - startedAt,
        message: 'Firestore client is offline or unreachable.',
      };
    }
    // Permission error or missing test doc still confirms live server reachability
    return {
      ok: true,
      offline: false,
      latencyMs: Date.now() - startedAt,
      message: `Firestore server reachable (${activeConfig.projectId}).`,
    };
  }
}

// Startup connectivity probe in browser environments
if (typeof window !== 'undefined' && hasConfiguredFirebaseEnv()) {
  void testFirestoreConnection();
}
