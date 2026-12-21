/*
 * Sign-in and sign-out log (session tracking). The administrator sees the
 * latest events, including failed attempts, on the Staff accounts page.
 */
const { pool } = require('../config/db');

async function record(eventType, { staffId = null, email, ip = null, userAgent = null }) {
  await pool.execute(
    'INSERT INTO auth_event (event_type, staff_id, email, ip_address, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [eventType, staffId, String(email || '').slice(0, 150), ip ? String(ip).slice(0, 45) : null,
      userAgent ? String(userAgent).slice(0, 255) : null, new Date()]
  );
}

async function listRecent(limit) {
  // limit is a whole number checked by the route validator (1 to 100)
  const [rows] = await pool.query(
    `SELECT e.event_id AS eventId, e.event_type AS eventType, e.email, e.ip_address AS ipAddress,
            e.user_agent AS userAgent, e.created_at AS createdAt, s.name AS staffName
     FROM auth_event e
     LEFT JOIN staff_user s ON s.staff_id = e.staff_id
     ORDER BY e.created_at DESC, e.event_id DESC
     LIMIT ?`,
    [limit]
  );
  return rows;
}

module.exports = { record, listRecent };
