import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  fbSignOut,
  onAuthStateChanged,
  FirebaseUser,
} from '../lib/firebase';
import { db as dexieDb } from '../db/db';
import {
  syncService,
  type CrossDeviceBootstrapResult,
  type FirebaseUserProfileDoc,
} from '../services/syncService';

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: FirebaseUserProfileDoc | null;
  bootstrapData: CrossDeviceBootstrapResult | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInEmail: (e: string, p: string) => Promise<void>;
  signUpEmail: (e: string, p: string) => Promise<void>;
  signOut: () => Promise<boolean>; // returns false if aborted due to unsynced receipts
  refreshBootstrap: () => Promise<CrossDeviceBootstrapResult | null>;
  unsyncedReceiptsCount: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isMobileOrPopupBlockedError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '');
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/unauthorized-domain'
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<FirebaseUserProfileDoc | null>(null);
  const [bootstrapData, setBootstrapData] = useState<CrossDeviceBootstrapResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [unsyncedReceiptsCount, setUnsyncedReceiptsCount] = useState(0);

  const runBootstrapForUser = useCallback(async (user: FirebaseUser): Promise<CrossDeviceBootstrapResult | null> => {
    try {
      const result = await syncService.ensureUserProfileAndBootstrap({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
      setUserProfile(result.profile);
      setBootstrapData(result);
      return result;
    } catch {
      return null;
    }
  }, []);

  const refreshBootstrap = useCallback(async (): Promise<CrossDeviceBootstrapResult | null> => {
    if (!auth.currentUser) return null;
    return runBootstrapForUser(auth.currentUser);
  }, [runBootstrapForUser]);

  useEffect(() => {
    syncService.initOnlineListener();
    let mounted = true;

    void getRedirectResult(auth)
      .then((res) => {
        if (mounted && res?.user) {
          setFirebaseUser(res.user);
          void runBootstrapForUser(res.user);
        }
      })
      .catch(() => undefined);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      setFirebaseUser(user);
      if (user) {
        await runBootstrapForUser(user);
      } else {
        setUserProfile(null);
        setBootstrapData(null);
      }
      if (mounted) {
        setLoading(false);
      }
    });

    const checkUnsynced = async () => {
      try {
        const [salesCount, catalogMutCount] = await Promise.all([
          dexieDb.pendingSales.where('synced').equals(0).count(),
          dexieDb.pendingCatalogMutations.where('synced').equals(0).count(),
        ]);
        if (mounted) {
          setUnsyncedReceiptsCount(salesCount + catalogMutCount);
        }
      } catch {
        if (mounted) setUnsyncedReceiptsCount(0);
      }
    };
    void checkUnsynced();
    const interval = setInterval(checkUnsynced, 5000);

    return () => {
      mounted = false;
      unsubscribe();
      clearInterval(interval);
    };
  }, [runBootstrapForUser]);

  const signInWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred?.user) {
        await runBootstrapForUser(cred.user);
      }
    } catch (err) {
      if (isMobileOrPopupBlockedError(err)) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const signInEmail = async (e: string, p: string) => {
    const cred = await signInWithEmailAndPassword(auth, e.trim(), p);
    if (cred?.user) {
      await runBootstrapForUser(cred.user);
    }
  };

  const signUpEmail = async (e: string, p: string) => {
    const cred = await createUserWithEmailAndPassword(auth, e.trim(), p);
    if (cred?.user) {
      await runBootstrapForUser(cred.user);
    }
  };

  const signOut = async (): Promise<boolean> => {
    const unsyncedCount = await dexieDb.pendingSales.where('synced').equals(0).count();
    if (unsyncedCount > 0) {
      const confirmLogout = window.confirm(
        `WARNING: You have ${unsyncedCount} unsynced offline POS receipt(s) stored locally!\n\nSigning out now will keep them in your local outbox, but they will not sync until you log back in online.\n\nDo you still want to sign out?`
      );
      if (!confirmLogout) return false;
    }

    await fbSignOut(auth);
    setUserProfile(null);
    setBootstrapData(null);
    try {
      localStorage.removeItem('mbite_active_session');
    } catch {}
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        bootstrapData,
        loading,
        signInWithGoogle,
        signInEmail,
        signUpEmail,
        signOut,
        refreshBootstrap,
        unsyncedReceiptsCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
