import type { NextFunction, Request, Response } from 'express';
import { getOrCreateProfile, upsertUserAccount } from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { isServerSessionToken, verifySessionToken } from '../lib/session.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name?: string;
  provider: 'google' | 'password';
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authToken?: string;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  try {
    if (isServerSessionToken(token)) {
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
        return;
      }
      req.user = {
        uid: payload.uid,
        email: payload.email,
        name: payload.name,
        provider: 'password',
      };
      req.authToken = token;
      await getOrCreateProfile(payload.uid, payload.email, payload.name);
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@student.local`;
    req.user = {
      uid: decoded.uid,
      email,
      name: decoded.name,
      provider: 'google',
    };
    req.authToken = token;

    await upsertUserAccount({
      uid: decoded.uid,
      email,
      authProvider: 'google',
    });
    await getOrCreateProfile(decoded.uid, email, decoded.name);
    next();
  } catch (error) {
    console.error('Authentication verification error:', error);
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
};

/**
 * Non-blocking optional authentication for endpoints that support both guest visitors
 * and signed-in students. Performs strictly read-only token verification with zero DB writes.
 */
export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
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
    if (isServerSessionToken(token)) {
      const payload = verifySessionToken(token);
      if (payload) {
        req.user = {
          uid: payload.uid,
          email: payload.email,
          name: payload.name,
          provider: 'password',
        };
        req.authToken = token;
      }
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@student.local`;
    req.user = {
      uid: decoded.uid,
      email,
      name: decoded.name,
      provider: 'google',
    };
    req.authToken = token;
  } catch {
    // Invalid or expired token is never trusted for personalized context; continue safely as guest
    req.user = undefined;
    req.authToken = undefined;
  }

  next();
};

