const jwt = require('jsonwebtoken');
const { HttpError } = require('./utils');

const SECRET = () => process.env.JWT_SECRET || 'dev-secret-change-me';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, SECRET(), { expiresIn: '7d' });
}

function authenticate(db) {
  return (req, _res, next) => {
    const h = req.headers.authorization || '';
    const [scheme, token] = h.split(' ');
    if (scheme !== 'Bearer' || !token) return next(new HttpError(401, 'Authentication required'));
    try {
      const payload = jwt.verify(token, SECRET());
      const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.sub);
      if (!user) return next(new HttpError(401, 'User no longer exists'));
      req.user = user;
      next();
    } catch {
      next(new HttpError(401, 'Invalid or expired token'));
    }
  };
}

function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Admin only'));
  next();
}

module.exports = { signToken, authenticate, requireAdmin };
