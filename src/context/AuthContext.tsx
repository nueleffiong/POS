import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  fbSignOut, 
  onAuthStateChanged,
  FirebaseUser 
} from '../lib/firebase';
import { db as dexieDb } from '../db/db';

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInEmail: (e: string, p: string) => Promise<void>;
  signUpEmail: (e: string, p: string) => Promise<void>;
  signOut: () => Promise<boolean>; // returns false if aborted due to unsynced receipts
  unsyncedReceiptsCount: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unsyncedReceiptsCount, setUnsyncedReceiptsCount] = useState(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setLoading(false);
    });

    // Check unsynced pending sales in IndexedDB
    const checkUnsynced = async () => {
      try {
        const count = await dexieDb.pendingSales.where('synced').equals(0).count();
        setUnsyncedReceiptsCount(count);
      } catch {
        setUnsyncedReceiptsCount(0);
      }
    };
    checkUnsynced();
    const interval = setInterval(checkUnsynced, 5000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInEmail = async (e: string, p: string) => {
    await signInWithEmailAndPassword(auth, e, p);
  };

  const signUpEmail = async (e: string, p: string) => {
    await createUserWithEmailAndPassword(auth, e, p);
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
    // Logout Safety Check: Clear active session token but preserve catalog store intact
    try {
      localStorage.removeItem('mbite_active_session');
    } catch {}
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        loading,
        signInWithGoogle,
        signInEmail,
        signUpEmail,
        signOut,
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
