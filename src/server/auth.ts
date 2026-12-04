import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export type UserRole = 'citizen' | 'volunteer' | 'organization' | 'verified_authority' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  city: string;
  country: string;
  roles: UserRole[];
  suspended: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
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
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return token;
}

export function getUserWithRoles(userId: string): AuthUser | null {
  const profile = db.prepare(
    'SELECT id, email, full_name, avatar_url, city, country, suspended FROM profiles WHERE id = ?'
  ).get(userId) as {
    id: string;
    email: string;
    full_name: string;
    avatar_url: string;
    city: string;
    country: string;
    suspended: number;
  } | undefined;
  if (!profile) return null;
  const rolesRows = db.prepare('SELECT role FROM user_roles WHERE user_id = ?').all(userId) as { role: UserRole }[];
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url || '',
    city: profile.city || '',
    country: profile.country || 'India',
    roles: rolesRows.map((r) => r.role),
    suspended: Boolean(profile.suspended),
  };
}

export function resolveSessionUser(token: string): AuthUser | null {
  const row = db.prepare(
    'SELECT user_id, expires_at FROM sessions WHERE token = ?'
  ).get(token) as { user_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return getUserWithRoles(row.user_id);
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) {
      const user = resolveSessionUser(token);
      if (user && !user.suspended) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = header.slice('Bearer '.length).trim();
  const user = resolveSessionUser(token);
  if (!user) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  if (user.suspended) {
    return res.status(403).json({ error: 'Account is suspended by an administrator.' });
  }
  req.user = user;
  next();
}

export function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const has = req.user.roles.some((r) => allowed.includes(r));
    if (!has) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}

// Simple in-memory rate limiter for abuse protection
const rateWindowMap = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const existing = rateWindowMap.get(key);
    if (!existing || existing.resetAt < now) {
      rateWindowMap.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    existing.count += 1;
    next();
  };
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM user_roles WHERE role = 'admin'").get() as { cnt: number };
  return row.cnt > 0;
}

export function logAudit(actorId: string | null, action: string, targetType: string, targetId: string, details = '') {
  db.prepare(
    'INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(`aud-${crypto.randomUUID().slice(0, 10)}`, actorId, action, targetType, targetId, details);
}

export function createNotification(userId: string, type: string, title: string, message: string, linkTarget = '') {
  db.prepare(
    'INSERT INTO notifications (id, user_id, type, title, message, link_target) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(`ntf-${crypto.randomUUID().slice(0, 10)}`, userId, type, title, message, linkTarget);
}
