const express = require('express');
const { HttpError, wrap, parseId } = require('../utils');
const { authenticate, requireAdmin } = require('../auth');

// Workshop row + live availability (confirmed bookings only).
const SELECT_WITH_SEATS = `
  SELECT w.*,
         (SELECT COUNT(*) FROM bookings b WHERE b.workshop_id = w.id AND b.status = 'confirmed') AS booked
  FROM workshops w
`;

function present(w) {
  return { ...w, available: Math.max(0, w.capacity - w.booked), is_full: w.booked >= w.capacity };
}

function validate(body, { partial }) {
  const out = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has('title')) {
    if (typeof body.title !== 'string' || !body.title.trim()) throw new HttpError(400, 'title is required');
    out.title = body.title.trim();
  }
  if (has('description')) {
    if (typeof body.description !== 'string') throw new HttpError(400, 'description must be a string');
    out.description = body.description;
  }
  if (has('location')) {
    if (typeof body.location !== 'string') throw new HttpError(400, 'location must be a string');
    out.location = body.location;
  }
  if (!partial || has('starts_at')) {
    const d = new Date(body.starts_at);
    if (typeof body.starts_at !== 'string' || Number.isNaN(d.getTime())) {
      throw new HttpError(400, 'starts_at must be a valid ISO date string');
    }
    out.starts_at = d.toISOString();
  }
  if (!partial || has('capacity')) {
    if (!Number.isInteger(body.capacity) || body.capacity < 1) {
      throw new HttpError(400, 'capacity must be a positive integer');
    }
    out.capacity = body.capacity;
  }
  return out;
}

module.exports = (db) => {
  const r = express.Router();
  const auth = authenticate(db);

  const getOne = (id) => db.prepare(`${SELECT_WITH_SEATS} WHERE w.id = ?`).get(id);

  // Public: list / search. ?q=text &upcoming=true &available=true
  r.get('/', wrap((req, res) => {
    const where = [];
    const params = [];
    if (req.query.q) {
      where.push('(w.title LIKE ? OR w.description LIKE ?)');
      params.push(`%${req.query.q}%`, `%${req.query.q}%`);
    }
    if (req.query.upcoming === 'true') {
      where.push('w.starts_at >= ?');
      params.push(new Date().toISOString());
    }
    let sql = SELECT_WITH_SEATS + (where.length ? ` WHERE ${where.join(' AND ')}` : '') + ' ORDER BY w.starts_at ASC';
    let rows = db.prepare(sql).all(...params).map(present);
    if (req.query.available === 'true') rows = rows.filter((w) => !w.is_full);
    res.json({ workshops: rows });
  }));

  r.get('/:id', wrap((req, res) => {
    const w = getOne(parseId(req.params.id));
    if (!w) throw new HttpError(404, 'Workshop not found');
    res.json({ workshop: present(w) });
  }));

  r.post('/', auth, requireAdmin, wrap((req, res) => {
    const d = validate(req.body || {}, { partial: false });
    const info = db.prepare(
      'INSERT INTO workshops (title, description, location, starts_at, capacity, created_by) VALUES (?,?,?,?,?,?)'
    ).run(d.title, d.description ?? '', d.location ?? '', d.starts_at, d.capacity, req.user.id);
    res.status(201).json({ workshop: present(getOne(info.lastInsertRowid)) });
  }));

  r.put('/:id', auth, requireAdmin, wrap((req, res) => {
    const id = parseId(req.params.id);
    const d = validate(req.body || {}, { partial: true });
    if (!Object.keys(d).length) throw new HttpError(400, 'No fields to update');

    const tx = db.transaction(() => {
      const current = getOne(id);
      if (!current) throw new HttpError(404, 'Workshop not found');
      if (d.capacity !== undefined && d.capacity < current.booked) {
        throw new HttpError(409, `Cannot set capacity below current bookings (${current.booked})`);
      }
      const keys = Object.keys(d);
      db.prepare(`UPDATE workshops SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
        .run(...keys.map((k) => d[k]), id);
    });
    tx.immediate();
    res.json({ workshop: present(getOne(id)) });
  }));

  // Bookings cascade-delete with the workshop.
  r.delete('/:id', auth, requireAdmin, wrap((req, res) => {
    const id = parseId(req.params.id);
    const info = db.prepare('DELETE FROM workshops WHERE id = ?').run(id);
    if (!info.changes) throw new HttpError(404, 'Workshop not found');
    res.status(204).end();
  }));

  // Admin: participants list
  r.get('/:id/participants', auth, requireAdmin, wrap((req, res) => {
    const id = parseId(req.params.id);
    if (!getOne(id)) throw new HttpError(404, 'Workshop not found');
    const participants = db.prepare(`
      SELECT b.id AS booking_id, u.id AS user_id, u.name, u.email, b.created_at AS booked_at
      FROM bookings b JOIN users u ON u.id = b.user_id
      WHERE b.workshop_id = ? AND b.status = 'confirmed'
      ORDER BY b.created_at ASC, b.id ASC
    `).all(id);
    res.json({ participants });
  }));

  // Student: book a place. Check + insert run in one IMMEDIATE transaction => no overbooking.
  r.post('/:id/book', auth, wrap((req, res) => {
    const workshopId = parseId(req.params.id);
    const userId = req.user.id;

    const tx = db.transaction(() => {
      const w = getOne(workshopId);
      if (!w) throw new HttpError(404, 'Workshop not found');
      if (new Date(w.starts_at) <= new Date()) throw new HttpError(409, 'Workshop already started');
      const dup = db.prepare(
        "SELECT 1 FROM bookings WHERE user_id = ? AND workshop_id = ? AND status = 'confirmed'"
      ).get(userId, workshopId);
      if (dup) throw new HttpError(409, 'You already booked this workshop');
      if (w.booked >= w.capacity) throw new HttpError(409, 'Workshop is full');
      const info = db.prepare('INSERT INTO bookings (user_id, workshop_id) VALUES (?,?)').run(userId, workshopId);
      return info.lastInsertRowid;
    });

    let bookingId;
    try {
      bookingId = tx.immediate();
    } catch (e) {
      // Safety net: partial unique index fired
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new HttpError(409, 'You already booked this workshop');
      throw e;
    }
    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    res.status(201).json({ booking, workshop: present(getOne(workshopId)) });
  }));

  return r;
};
