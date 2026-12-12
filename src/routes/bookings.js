const express = require('express');
const { HttpError, wrap, parseId } = require('../utils');
const { authenticate, requireAdmin } = require('../auth');

const BOOKING_VIEW = `
  SELECT b.id, b.status, b.created_at, b.cancelled_at, b.workshop_id,
         w.title, w.location, w.starts_at
  FROM bookings b JOIN workshops w ON w.id = b.workshop_id
`;

module.exports = (db) => {
  const r = express.Router();
  r.use(authenticate(db));

  // My bookings. ?status=confirmed|cancelled
  r.get('/me', wrap((req, res) => {
    const { status } = req.query;
    if (status && !['confirmed', 'cancelled'].includes(status)) throw new HttpError(400, 'Invalid status');
    const rows = db.prepare(
      `${BOOKING_VIEW} WHERE b.user_id = ? ${status ? 'AND b.status = ?' : ''} ORDER BY w.starts_at ASC`
    ).all(...(status ? [req.user.id, status] : [req.user.id]));
    res.json({ bookings: rows });
  }));

  // Cancel (owner or admin). Soft-cancel keeps history and frees the seat.
  r.delete('/:id', wrap((req, res) => {
    const id = parseId(req.params.id);
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.user_id !== req.user.id && req.user.role !== 'admin') throw new HttpError(403, 'Not your booking');
    if (b.status === 'cancelled') throw new HttpError(409, 'Booking already cancelled');
    db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ?").run(id);
    res.json({ booking: db.prepare(`${BOOKING_VIEW} WHERE b.id = ?`).get(id) });
  }));

  // Admin: all bookings
  r.get('/', requireAdmin, wrap((_req, res) => {
    const rows = db.prepare(`
      SELECT b.id, b.status, b.created_at, b.workshop_id, w.title, u.id AS user_id, u.name, u.email
      FROM bookings b JOIN workshops w ON w.id = b.workshop_id JOIN users u ON u.id = b.user_id
      ORDER BY b.created_at DESC, b.id DESC
    `).all();
    res.json({ bookings: rows });
  }));

  return r;
};
