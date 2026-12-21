/*
 * StaffUser data access. Only findForLogin() reads password_hash; every
 * other query leaves it out, so a hash can never reach an API response.
 */
const { pool } = require('../config/db');
const { ROLE_LABELS } = require('../domain/constants');

const PUBLIC_COLUMNS = `staff_id AS staffId, name, email, role, work_zone AS workZone,
  is_active AS isActive, created_at AS createdAt, last_login_at AS lastLoginAt`;

function toStaff(row) {
  if (!row) return null;
  return {
    staffId: row.staffId,
    name: row.name,
    email: row.email,
    role: row.role,
    roleLabel: ROLE_LABELS[row.role] || row.role,
    workZone: row.workZone || null,
    isActive: row.isActive === undefined ? undefined : Boolean(row.isActive),
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt || null
  };
}

/** Includes the password hash. Used only by the login service. */
async function findForLogin(email) {
  const [rows] = await pool.execute(
    `SELECT ${PUBLIC_COLUMNS}, password_hash AS passwordHash FROM staff_user WHERE email = ?`,
    [email]
  );
  if (!rows[0]) return null;
  return { ...toStaff(rows[0]), passwordHash: rows[0].passwordHash };
}

/** The signed-in user, checked again on every request (see middleware/auth.js). */
async function findActiveById(staffId) {
  const [rows] = await pool.execute(
    `SELECT ${PUBLIC_COLUMNS} FROM staff_user WHERE staff_id = ? AND is_active = 1`,
    [staffId]
  );
  return toStaff(rows[0]);
}

async function findById(staffId) {
  const [rows] = await pool.execute(`SELECT ${PUBLIC_COLUMNS} FROM staff_user WHERE staff_id = ?`, [staffId]);
  return toStaff(rows[0]);
}

async function existsByEmail(email) {
  const [rows] = await pool.execute('SELECT 1 FROM staff_user WHERE email = ?', [email]);
  return rows.length > 0;
}

async function listAll() {
  const [rows] = await pool.execute(`SELECT ${PUBLIC_COLUMNS} FROM staff_user ORDER BY role, name`);
  return rows.map(toStaff);
}

async function listActiveSupervisors() {
  const [rows] = await pool.execute(
    `SELECT ${PUBLIC_COLUMNS} FROM staff_user
     WHERE role = 'SiteSupervisor' AND is_active = 1
     ORDER BY FIELD(work_zone, 'Komtar', 'Jelutong', 'Gelugor', 'Bayan Baru', 'Bayan Lepas'), name`
  );
  return rows.map(toStaff);
}

async function create({ name, email, passwordHash, role, workZone }) {
  const [r] = await pool.execute(
    'INSERT INTO staff_user (name, email, password_hash, role, work_zone, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [name, email, passwordHash, role, workZone || null, new Date()]
  );
  return findById(r.insertId);
}

async function setActive(staffId, isActive) {
  await pool.execute('UPDATE staff_user SET is_active = ? WHERE staff_id = ?', [isActive ? 1 : 0, staffId]);
  return findById(staffId);
}

async function recordLogin(staffId) {
  await pool.execute('UPDATE staff_user SET last_login_at = ? WHERE staff_id = ?', [new Date(), staffId]);
}

module.exports = {
  findForLogin, findActiveById, findById, existsByEmail, listAll, listActiveSupervisors,
  create, setActive, recordLogin
};
