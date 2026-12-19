import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getAccountContextByUid, syncUserProfile, type AccountContext } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  account?: AccountContext;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise : jeton manquant.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentification requise : jeton vide.' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Session invalide ou expirée.' });
    return;
  }

  try {
    req.user = decoded;

    const existing = await getAccountContextByUid(decoded.uid);
    if (existing) {
      req.account = existing;
    } else {
      await syncUserProfile(
        decoded.uid,
        decoded.email ?? '',
        typeof decoded.name === 'string' ? decoded.name : ''
      );
      const created = await getAccountContextByUid(decoded.uid);
      if (created) {
        req.account = created;
      }
    }

    if (req.account && !req.account.profile.isActive) {
      res.status(403).json({ error: 'Compte suspendu.' });
      return;
    }

    next();
  } catch (error) {
    console.error('Account context load failed:', error);
    res.status(503).json({ error: 'Service temporairement indisponible. Réessayez dans un instant.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;

    let account = await getAccountContextByUid(decoded.uid);
    if (!account) {
      await syncUserProfile(
        decoded.uid,
        decoded.email ?? '',
        typeof decoded.name === 'string' ? decoded.name : ''
      );
      account = await getAccountContextByUid(decoded.uid);
    }

    if (account && account.profile.isActive) {
      req.account = account;
    }
  } catch {
    // Non-fatal on public/optional-auth routes; caller remains unauthenticated
  }

  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.account || !req.account.isAdmin) {
    res.status(403).json({ error: 'Accès refusé : droits administrateur requis.' });
    return;
  }
  next();
};

export const requireVip = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.account || (!req.account.isVip && !req.account.isAdmin)) {
    res.status(403).json({ error: 'Accès réservé aux abonnés VIP actifs.' });
    return;
  }
  next();
};
