import { initializeApp, getApps } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut as fbSignOut, 
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';

import firebaseConfigJson from '../../firebase-applet-config.json';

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

const firebaseConfig = {
  apiKey: (firebaseConfigJson as any).apiKey || getEnv('VITE_FIREBASE_API_KEY'),
  authDomain: (firebaseConfigJson as any).authDomain || getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: (firebaseConfigJson as any).projectId || getEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: (firebaseConfigJson as any).storageBucket || getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: (firebaseConfigJson as any).messagingSenderId || getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: (firebaseConfigJson as any).appId || getEnv('VITE_FIREBASE_APP_ID'),
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
const firestoreDbId = (firebaseConfigJson as any).firestoreDatabaseId || '(default)';

export const auth = getAuth(app);
export const db = getFirestore(app, firestoreDbId);
export const googleProvider = new GoogleAuthProvider();

export function getFirebaseDb() {
  return db;
}

export function getFirebaseEnvDiagnostics() {
  return {
    configured: Boolean(firebaseConfig.apiKey && firebaseConfig.projectId),
    projectId: firebaseConfig.projectId || '',
    databaseId: firestoreDbId,
    source: 'firebase-applet-config.json',
  };
}

export function handleFirestoreError(err: any, operation: string, path: string) {
  console.error(`Firestore ${operation} error at ${path}:`, err);
  return { error: err?.message || String(err) };
}

export async function testFirestoreConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, latencyMs: Date.now() - start, message: 'Connected to Firestore' };
  } catch (err: any) {
    if (err?.code === 'permission-denied' || err?.code === 'not-found') {
      return { ok: true, latencyMs: Date.now() - start, message: 'Connected to Firestore (rules secured)' };
    }
    return { ok: false, latencyMs: Date.now() - start, message: err?.message || String(err) };
  }
}

export async function testFirebaseConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  return testFirestoreConnection();
}

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  fbSignOut,
  onAuthStateChanged,
};
export type { FirebaseUser };
