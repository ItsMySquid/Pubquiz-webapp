import { randomBytes, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import db from './db.js';

const derive = promisify(scrypt);
const digest = token => createHash('sha256').update(token).digest('hex');
const cookieName = 'pq_auth';
const lifetime = 30 * 24 * 60 * 60 * 1000;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 1024) throw new Error('Gebruik een wachtwoord van 10 tot 1024 tekens');
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64);
  return `scrypt:${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 1024) return false;
  const [, salt, expected] = stored.split(':');
  const key = await derive(password, salt, 64);
  const hash = Buffer.from(expected, 'hex');
  return key.length === hash.length && timingSafeEqual(key, hash);
}

function cookieToken(req) {
  return (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1) || '';
}
function writeCookie(req, res, token, maxAge) {
  const secure = req.secure || process.env.PUBLIC_URL?.startsWith('https://');
  res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}
export function createSession(req, res, userId) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').run(Date.now());
  db.prepare('INSERT INTO auth_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(digest(token), userId, Date.now() + lifetime);
  writeCookie(req, res, token, lifetime / 1000);
}
export function endSession(req, res) {
  db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(digest(cookieToken(req)));
  writeCookie(req, res, '', 0);
}
export function identify(req, _res, next) {
  const token = cookieToken(req);
  req.user = token ? db.prepare('SELECT u.id,u.name,u.email,u.role FROM users u JOIN auth_sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?').get(digest(token), Date.now()) : null;
  if (!req.user && process.env.ADMIN_KEY && req.headers['x-admin-key'] === process.env.ADMIN_KEY) req.user = { id: null, role: 'maker', local: true };
  next();
}
export const requireUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Log eerst in' });
export const requireMaker = (req, res, next) => req.user?.role === 'maker' ? next() : res.status(403).json({ error: 'Alleen voor makers' });
export const canManage = (user, quiz) => !!user && !!quiz && (quiz.owner_id === user.id && user.id !== null || quiz.owner_id === null && user.role === 'maker');

export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.headers.origin) return next();
  const expected = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : `${req.protocol}://${req.get('host')}`;
  if (req.headers.origin !== expected) return res.status(403).json({ error: 'Onbekende herkomst' });
  next();
}

export function rateLimit(limit, windowMs) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    const key = req.ip;
    const entry = attempts.get(key) || { count: 0, until: now + windowMs };
    entry.count++;
    attempts.set(key, entry);
    if (entry.count > limit) {
      res.setHeader('Retry-After', Math.ceil((entry.until - now) / 1000));
      return res.status(429).json({ error: 'Te veel pogingen. Probeer het later opnieuw.' });
    }
    next();
  };
}

export function registerAuth(app) {
  app.get('/api/account', (req, res) => res.json({ user: req.user && !req.user.local ? req.user : null }));
  app.post('/api/register', rateLimit(20, 60 * 60 * 1000), async (req, res, next) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Vul een naam en geldig e-mailadres in' });
    let passwordHash;
    try { passwordHash = await hashPassword(req.body.password); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    try {
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return res.status(409).json({ error: 'Registreren met dit e-mailadres is niet mogelijk' });
      const { lastInsertRowid: id } = db.prepare('INSERT INTO users (name,email,password_hash) VALUES (?,?,?)').run(name, email, passwordHash);
      createSession(req, res, id);
      res.status(201).json({ user: { id, name, email, role: 'gebruiker' } });
    } catch (error) { next(error); }
  });
  app.post('/api/login', rateLimit(30, 15 * 60 * 1000), async (req, res, next) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
      const fallback = 'scrypt:00000000000000000000000000000000:' + '00'.repeat(64);
      const valid = await verifyPassword(req.body.password, user?.password_hash || fallback);
      if (!user || !valid) return res.status(401).json({ error: 'E-mailadres of wachtwoord klopt niet' });
      createSession(req, res, user.id);
      res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    } catch (error) { next(error); }
  });
  app.post('/api/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });
}
