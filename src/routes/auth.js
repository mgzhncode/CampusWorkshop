const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { HttpError, wrap } = require('../utils');
const { signToken, authenticate } = require('../auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = (db, { rateLimit: rl = {} } = {}) => {
  const r = express.Router();

  // rl === false disables limiting (tests). Failed logins only count toward the limit.
  const handler = (_req, _res, next) => next(new HttpError(429, 'Too many attempts, try again later'));
  const noop = (_req, _res, next) => next();
  const loginLimiter = rl === false ? noop : rateLimit({
    windowMs: rl.windowMs ?? 15 * 60 * 1000,
    limit: rl.loginMax ?? 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler,
  });
  const registerLimiter = rl === false ? noop : rateLimit({
    windowMs: rl.windowMs ?? 60 * 60 * 1000,
    limit: rl.registerMax ?? 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler,
  });

  r.post('/register', registerLimiter, wrap((req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) throw new HttpError(400, 'name must be at least 2 characters');
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'valid email is required');
    if (typeof password !== 'string' || password.length < 6) throw new HttpError(400, 'password must be at least 6 characters');

    const normalized = email.trim().toLowerCase();
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(normalized)) {
      throw new HttpError(409, 'Email already registered');
    }
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)')
      .run(name.trim(), normalized, hash);
    const user = { id: info.lastInsertRowid, name: name.trim(), email: normalized, role: 'student' };
    res.status(201).json({ user, token: signToken(user) });
  }));

  r.post('/login', loginLimiter, wrap((req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'email and password are required');
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!row || !bcrypt.compareSync(password, row.password_hash)) throw new HttpError(401, 'Invalid credentials');
    const user = { id: row.id, name: row.name, email: row.email, role: row.role };
    res.json({ user, token: signToken(user) });
  }));

  r.get('/me', authenticate(db), (req, res) => res.json({ user: req.user }));

  return r;
};
