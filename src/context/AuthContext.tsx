import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  authFetch,
  logOut,
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';

export interface BackendProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  country: string;
  isActive: boolean;
  createdAt: string;
}

export interface BackendSubscription {
  id: number;
  planCode?: string;
  planName: string;
  priceXof: number;
  isLifetime?: boolean;
  status: string;
  startsAt: string | null;
  expiresAt: string | null;
}

export interface SessionData {
  profile: BackendProfile;
  roles: string[];
  isAdmin: boolean;
  isVip: boolean;
  activeSubscription: BackendSubscription | null;
  canClaimFirstAdmin: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  session: SessionData | null;
  loading: boolean;
  error: string | null;
  refreshSession: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerAccount: (email: string, password: string, fullName: string, phone: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlightSyncRef = useRef<Promise<void> | null>(null);

  const refreshSession = useCallback(async () => {
    if (inFlightSyncRef.current) {
      return inFlightSyncRef.current;
    }

    const syncTask = (async () => {
      const current = auth.currentUser;
      if (!current) {
        setSession(null);
        setError(null);
        return;
      }

      const maxAttempts = 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const res = await authFetch('/api/auth/me');
          if (res.status === 401 || res.status === 403) {
            const body = await res.json().catch(() => ({}));
            setSession(null);
            setError(body.error || 'Session invalide ou expirée.');
            return;
          }
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            const msg = body.error || 'Impossible de charger votre session.';
            if (res.status >= 500 && attempt + 1 < maxAttempts) {
              await new Promise((r) => window.setTimeout(r, 900));
              continue;
            }
            throw new Error(msg);
          }

          const data = (await res.json()) as SessionData;
          setSession(data);
          setError(null);
          return;
        } catch (err: unknown) {
          if (attempt + 1 < maxAttempts && auth.currentUser) {
            await new Promise((r) => window.setTimeout(r, 900));
            continue;
          }
          const msg = err instanceof Error ? err.message : 'Erreur de session.';
          console.warn('Session sync deferred:', msg);
          setError(msg);
        }
      }
    })().finally(() => {
      inFlightSyncRef.current = null;
    });

    inFlightSyncRef.current = syncTask;
    return syncTask;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshSession();
      } else {
        setSession(null);
        setError(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [refreshSession]);

  const loginWithGoogle = async () => {
    setError(null);
    await signInWithGoogle();
    await refreshSession();
  };

  const loginWithEmail = async (email: string, password: string) => {
    setError(null);
    await signInWithEmail(email, password);
    await refreshSession();
  };

  const registerAccount = async (
    email: string,
    password: string,
    fullName: string,
    phone: string
  ) => {
    setError(null);
    await registerWithEmail(email.trim(), password);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: fullName.trim(), phone: phone.trim() }),
      });
      if (!res.ok) {
        console.warn('Initial profile update failed with status:', res.status);
      }
    } catch (err: unknown) {
      console.warn('Initial profile update deferred:', err);
    }
    await refreshSession();
  };

  const sendResetEmail = async (email: string) => {
    setError(null);
    await requestPasswordReset(email);
  };

  const logout = async () => {
    setError(null);
    await logOut();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        session,
        loading,
        error,
        refreshSession,
        loginWithGoogle,
        loginWithEmail,
        registerAccount,
        sendResetEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
