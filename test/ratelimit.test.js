const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

test('rate limit: login blocked with 429 after too many failed attempts; successes do not count', async () => {
  const db = createDb(':memory:');
  db.prepare("INSERT INTO users (name,email,password_hash) VALUES ('U','u@campus.edu',?)").run(bcrypt.hashSync('right-pass', 4));
  const server = createApp(db, { rateLimit: { loginMax: 3, registerMax: 2 } }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  try {
    // successful logins don't consume the budget
    for (let i = 0; i < 5; i++) assert.equal((await post('/api/auth/login', { email: 'u@campus.edu', password: 'right-pass' })).status, 200);
    // 3 failures allowed, 4th is blocked
    for (let i = 0; i < 3; i++) assert.equal((await post('/api/auth/login', { email: 'u@campus.edu', password: 'bad' })).status, 401);
    const blocked = await post('/api/auth/login', { email: 'u@campus.edu', password: 'bad' });
    assert.equal(blocked.status, 429);
    assert.match((await blocked.json()).error, /Too many/);

    // register limited too
    const reg = (n) => post('/api/auth/register', { name: 'Name', email: `n${n}@campus.edu`, password: 'secret123' });
    assert.equal((await reg(1)).status, 201);
    assert.equal((await reg(2)).status, 201);
    assert.equal((await reg(3)).status, 429);
  } finally {
    server.close();
  }
});
