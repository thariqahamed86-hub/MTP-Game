import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const OWNER_ADMIN_EMAIL = 'thariqahamed86@gmail.com';
const SESSION_SECRET =
  process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedUser {
  id: number;
  uid: string;
  username: string;
  displayName: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  avatarColor: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function signSessionToken(payload: { uid: string; email: string }): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `mtp.${body}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string; email: string } | null {
  if (!token.startsWith('mtp.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      uid: string;
      email: string;
      exp: number;
    };
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: parsed.uid, email: parsed.email };
  } catch {
    return null;
  }
}

export async function upsertUserFromFirebase(
  uid: string,
  email: string,
  displayName?: string,
): Promise<AuthenticatedUser> {
  const safeEmail = email || `${uid}@mtp.games`;
  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing.length > 0) {
    const u = existing[0];
    return {
      id: u.id,
      uid: u.uid,
      username: u.username,
      displayName: u.displayName,
      email: u.email,
      role: u.role as 'user' | 'moderator' | 'admin',
      avatarColor: u.avatarColor,
    };
  }

  const baseName = (displayName || safeEmail.split('@')[0] || 'player')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .toLowerCase()
    .slice(0, 16);
  const uniqueUsername = `${baseName || 'player'}_${uid.slice(0, 5).toLowerCase()}`;
  const isOwner = safeEmail.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();

  const [created] = await db
    .insert(users)
    .values({
      uid,
      username: uniqueUsername,
      displayName: displayName || safeEmail.split('@')[0] || 'MTP Player',
      email: safeEmail,
      role: isOwner ? 'admin' : 'user',
      xp: isOwner ? 2450 : 250,
      level: isOwner ? 10 : 2,
      avatarColor: isOwner ? '#F97316' : '#3B82F6',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: safeEmail },
    })
    .returning();

  return {
    id: created.id,
    uid: created.uid,
    username: created.username,
    displayName: created.displayName,
    email: created.email,
    role: created.role as 'user' | 'moderator' | 'admin',
    avatarColor: created.avatarColor,
  };
}

export async function resolveTokenToUser(token: string): Promise<AuthenticatedUser | null> {
  if (token.startsWith('mtp.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const rows = await db.select().from(users).where(eq(users.uid, payload.uid)).limit(1);
    if (!rows.length) return null;
    const u = rows[0];
    return {
      id: u.id,
      uid: u.uid,
      username: u.username,
      displayName: u.displayName,
      email: u.email,
      role: u.role as 'user' | 'moderator' | 'admin',
      avatarColor: u.avatarColor,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return await upsertUserFromFirebase(
      decoded.uid,
      decoded.email ?? '',
      typeof decoded.name === 'string' ? decoded.name : undefined,
    );
  } catch {
    return null;
  }
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) {
      req.authUser = (await resolveTokenToUser(token)) ?? undefined;
    }
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await resolveTokenToUser(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  req.authUser = user;
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.authUser || req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
};
