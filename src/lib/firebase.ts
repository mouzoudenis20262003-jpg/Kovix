import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const registerWithEmail = (email: string, password: string) =>
  createUserWithEmailAndPassword(auth, email, password);
export const requestPasswordReset = (email: string) =>
  sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Connexion hors ligne détectée. Vérifiez votre accès internet.');
  }

  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentification requise.');
  }

  const executeRequest = async (forceRefreshToken: boolean): Promise<Response> => {
    const token = await user.getIdToken(forceRefreshToken);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30_000);
    const onExternalAbort = () => controller.abort();

    if (init.signal) {
      if (init.signal.aborted) {
        window.clearTimeout(timeoutId);
        controller.abort();
      } else {
        init.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      return await fetch(input, { ...init, headers, signal: controller.signal });
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (init.signal?.aborted) {
          throw err;
        }
        throw new Error('Délai réseau dépassé. Vérifiez votre connexion et réessayez.');
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
      if (init.signal) {
        init.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  };

  const response = await executeRequest(false);
  if (response.status === 401 && !init.signal?.aborted) {
    return executeRequest(true);
  }
  return response;
}
