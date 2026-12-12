const bcrypt = require('bcryptjs');
const { createDb } = require('./db');

const db = createDb();

const upsertUser = db.prepare(`
  INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)
  ON CONFLICT(email) DO NOTHING
`);
upsertUser.run('Admin', 'admin@campus.edu', bcrypt.hashSync('admin123', 10), 'admin');
upsertUser.run('Student Demo', 'student@campus.edu', bcrypt.hashSync('student123', 10), 'student');

if (db.prepare('SELECT COUNT(*) c FROM workshops').get().c === 0) {
  const admin = db.prepare("SELECT id FROM users WHERE email = 'admin@campus.edu'").get();
  const day = 86400000;
  const ins = db.prepare('INSERT INTO workshops (title, description, location, starts_at, capacity, created_by) VALUES (?,?,?,?,?,?)');
  [
    ['Intro to Git & GitHub', 'Branches, PRs, and team workflow.', 'Room 101', 2, 20],
    ['Figma for Beginners', 'UI design basics.', 'Room 204', 4, 15],
    ['Public Speaking 101', 'Pitch your idea with confidence.', 'Auditorium', 6, 40],
    ['Intro to Docker', 'Containers for developers.', 'Lab 3', 8, 2],
  ].forEach(([t, d, l, days, cap]) =>
    ins.run(t, d, l, new Date(Date.now() + days * day).toISOString(), cap, admin.id));
}

console.log('Seeded. admin@campus.edu / admin123, student@campus.edu / student123');
