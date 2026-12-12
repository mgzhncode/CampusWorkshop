const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, base, db;
const future = (days = 3) => new Date(Date.now() + days * 86400000).toISOString();

async function api(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function registerStudent(n) {
  const r = await api('POST', '/api/auth/register', {
    body: { name: `Student ${n}`, email: `s${n}@campus.edu`, password: 'secret123' },
  });
  assert.equal(r.status, 201);
  return r.body.token;
}

let adminToken;
before(async () => {
  process.env.JWT_SECRET = 'test-secret';
  db = createDb(':memory:');
  db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin','admin@campus.edu',?,'admin')")
    .run(bcrypt.hashSync('admin123', 4));
  server = createApp(db, { rateLimit: false }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('POST', '/api/auth/login', { body: { email: 'admin@campus.edu', password: 'admin123' } })).body.token;
});
after(() => server.close());

async function newWorkshop(capacity = 2, starts_at = future()) {
  const r = await api('POST', '/api/workshops', {
    token: adminToken, body: { title: 'WS', starts_at, capacity },
  });
  assert.equal(r.status, 201);
  return r.body.workshop;
}

test('auth: validation, duplicate email, bad login', async () => {
  assert.equal((await api('POST', '/api/auth/register', { body: { name: 'a', email: 'x', password: '1' } })).status, 400);
  await registerStudent(900);
  const dup = await api('POST', '/api/auth/register', { body: { name: 'Dup', email: 's900@campus.edu', password: 'secret123' } });
  assert.equal(dup.status, 409);
  assert.equal((await api('POST', '/api/auth/login', { body: { email: 's900@campus.edu', password: 'wrong' } })).status, 401);
});

test('workshops: only admin can create/edit/delete', async () => {
  const t = await registerStudent(1);
  const body = { title: 'X', starts_at: future(), capacity: 5 };
  assert.equal((await api('POST', '/api/workshops', { body })).status, 401);
  assert.equal((await api('POST', '/api/workshops', { token: t, body })).status, 403);
  const w = await newWorkshop(5);
  assert.equal((await api('PUT', `/api/workshops/${w.id}`, { token: t, body: { title: 'Y' } })).status, 403);
  assert.equal((await api('DELETE', `/api/workshops/${w.id}`, { token: t })).status, 403);
});

test('workshops: create validation, edit, delete, 404', async () => {
  const bad = await api('POST', '/api/workshops', { token: adminToken, body: { title: '', starts_at: 'nope', capacity: 0 } });
  assert.equal(bad.status, 400);
  const w = await newWorkshop(5);
  assert.equal(w.available, 5);
  const upd = await api('PUT', `/api/workshops/${w.id}`, { token: adminToken, body: { title: 'Renamed', capacity: 8 } });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.workshop.title, 'Renamed');
  assert.equal(upd.body.workshop.capacity, 8);
  assert.equal((await api('DELETE', `/api/workshops/${w.id}`, { token: adminToken })).status, 204);
  assert.equal((await api('GET', `/api/workshops/${w.id}`)).status, 404);
  assert.equal((await api('GET', '/api/workshops/abc')).status, 400);
});

test('booking: happy path decrements availability, shows in my bookings', async () => {
  const t = await registerStudent(2);
  const w = await newWorkshop(2);
  const r = await api('POST', `/api/workshops/${w.id}/book`, { token: t });
  assert.equal(r.status, 201);
  assert.equal(r.body.workshop.available, 1);
  const mine = await api('GET', '/api/bookings/me', { token: t });
  assert.equal(mine.body.bookings.length, 1);
});

test('booking: duplicate prevented', async () => {
  const t = await registerStudent(3);
  const w = await newWorkshop(5);
  assert.equal((await api('POST', `/api/workshops/${w.id}/book`, { token: t })).status, 201);
  assert.equal((await api('POST', `/api/workshops/${w.id}/book`, { token: t })).status, 409);
});

test('booking: DB unique index blocks duplicates even if app check is bypassed', () => {
  const w = db.prepare("INSERT INTO workshops (title,starts_at,capacity) VALUES ('raw',?,5)").run(future()).lastInsertRowid;
  const u = db.prepare("SELECT id FROM users WHERE email='s3@campus.edu'").get().id;
  db.prepare('INSERT INTO bookings (user_id, workshop_id) VALUES (?,?)').run(u, w);
  assert.throws(() => db.prepare('INSERT INTO bookings (user_id, workshop_id) VALUES (?,?)').run(u, w), /UNIQUE/);
});

test('booking: overbooking prevented (sequential and concurrent)', async () => {
  const w = await newWorkshop(3);
  const tokens = await Promise.all([10, 11, 12, 13, 14, 15, 16, 17].map(registerStudent));
  const results = await Promise.all(tokens.map((t) => api('POST', `/api/workshops/${w.id}/book`, { token: t })));
  assert.equal(results.filter((r) => r.status === 201).length, 3);
  assert.equal(results.filter((r) => r.status === 409).length, 5);
  const after = await api('GET', `/api/workshops/${w.id}`);
  assert.equal(after.body.workshop.available, 0);
  assert.equal(after.body.workshop.is_full, true);
});

test('booking: cancel frees seat, allows rebooking, blocks others and double-cancel', async () => {
  const a = await registerStudent(20);
  const b = await registerStudent(21);
  const w = await newWorkshop(1);
  const booked = await api('POST', `/api/workshops/${w.id}/book`, { token: a });
  const id = booked.body.booking.id;
  assert.equal((await api('POST', `/api/workshops/${w.id}/book`, { token: b })).status, 409); // full
  assert.equal((await api('DELETE', `/api/bookings/${id}`, { token: b })).status, 403);
  assert.equal((await api('DELETE', `/api/bookings/${id}`, { token: a })).status, 200);
  assert.equal((await api('DELETE', `/api/bookings/${id}`, { token: a })).status, 409);
  assert.equal((await api('POST', `/api/workshops/${w.id}/book`, { token: b })).status, 201); // seat freed
  assert.equal((await api('DELETE', `/api/bookings/${id}`, { token: adminToken })).status, 409);
});

test('booking: re-book after own cancellation works', async () => {
  const t = await registerStudent(22);
  const w = await newWorkshop(2);
  const b = await api('POST', `/api/workshops/${w.id}/book`, { token: t });
  await api('DELETE', `/api/bookings/${b.body.booking.id}`, { token: t });
  assert.equal((await api('POST', `/api/workshops/${w.id}/book`, { token: t })).status, 201);
});

test('booking: unknown / past workshop, unauthenticated', async () => {
  const t = await registerStudent(23);
  assert.equal((await api('POST', '/api/workshops/99999/book', { token: t })).status, 404);
  const past = db.prepare("INSERT INTO workshops (title,starts_at,capacity) VALUES ('old',?,5)")
    .run(new Date(Date.now() - 86400000).toISOString()).lastInsertRowid;
  assert.equal((await api('POST', `/api/workshops/${past}/book`, { token: t })).status, 409);
  assert.equal((await api('POST', '/api/workshops/1/book')).status, 401);
});

test('workshops: cannot lower capacity below booked; delete cascades bookings', async () => {
  const t = await registerStudent(24);
  const t2 = await registerStudent(25);
  const w = await newWorkshop(3);
  await api('POST', `/api/workshops/${w.id}/book`, { token: t });
  await api('POST', `/api/workshops/${w.id}/book`, { token: t2 });
  assert.equal((await api('PUT', `/api/workshops/${w.id}`, { token: adminToken, body: { capacity: 1 } })).status, 409);
  const p = await api('GET', `/api/workshops/${w.id}/participants`, { token: adminToken });
  assert.equal(p.body.participants.length, 2);
  assert.equal((await api('GET', `/api/workshops/${w.id}/participants`, { token: t })).status, 403);
  await api('DELETE', `/api/workshops/${w.id}`, { token: adminToken });
  assert.equal((await api('GET', '/api/bookings/me', { token: t })).body.bookings.length, 0);
});

test('list: filters available/upcoming/search', async () => {
  const w = await newWorkshop(1, future(10));
  const t = await registerStudent(26);
  await api('POST', `/api/workshops/${w.id}/book`, { token: t });
  const avail = await api('GET', '/api/workshops?available=true');
  assert.ok(!avail.body.workshops.some((x) => x.id === w.id));
  const all = await api('GET', '/api/workshops?upcoming=true');
  assert.ok(all.body.workshops.some((x) => x.id === w.id));
});

test('errors: malformed JSON -> 400, unknown route -> 404, bad token -> 401', async () => {
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
  assert.equal((await api('GET', '/api/nope')).status, 404);
  assert.equal((await api('GET', '/api/bookings/me', { token: 'garbage' })).status, 401);
});
