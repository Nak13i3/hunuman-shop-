import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { q } from './db.js';
import { ApiError } from './validate.js';

export const hashPassword = (p) => bcrypt.hash(p, 10);
export const checkPassword = (p, hash) => bcrypt.compare(p, hash);

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, name: user.name }, config.jwtSecret, { expiresIn: '12h' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}

const bearer = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
};

/** Attach req.user when a valid token is sent; carry on as a guest otherwise. */
export function authOptional(req, _res, next) {
  const payload = verifyToken(bearer(req));
  if (payload) req.user = { id: payload.sub, role: payload.role, name: payload.name };
  next();
}

export function authRequired(req, _res, next) {
  const payload = verifyToken(bearer(req));
  if (!payload) return next(new ApiError(401, 'Please sign in'));
  req.user = { id: payload.sub, role: payload.role, name: payload.name };
  next();
}

export function adminRequired(req, _res, next) {
  authRequired(req, _res, (err) => {
    if (err) return next(err);
    if (req.user.role !== 'admin') return next(new ApiError(403, 'Admin only'));
    next();
  });
}

/** The admin account always follows ADMIN_EMAIL / ADMIN_PASSWORD from .env. */
export async function syncAdmin() {
  const hash = await hashPassword(config.adminPassword);
  await q(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, 'Shop Admin', $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin'`,
    [config.adminEmail, hash],
  );
}

// --- tiny in-memory limiter for failed logins and for order placing ---
export function makeLimiter({ max, windowMs }) {
  const hits = new Map();
  const recent = (key) => {
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    hits.set(key, list);
    return list;
  };
  return {
    blocked: (key) => recent(key).length >= max,
    hit: (key) => recent(key).push(Date.now()),
    clear: (key) => hits.delete(key),
  };
}
