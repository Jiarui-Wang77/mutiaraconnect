/*
 * FeedbackCase, StatusUpdate and photo data access.
 * Functions that take `conn` run inside a transaction started by the service.
 */
const { pool } = require('../config/db');

const supervisorName = (name, zone) => (name ? `${name}${zone ? ` (${zone})` : ''}` : null);

/* ------------------------------------------------------------------
 * Reference numbers: MC-<year>-<4 digits>
 * The counter row is updated with LAST_INSERT_ID(expr), which MySQL keeps
 * per connection. Two people submitting at the same moment can never get
 * the same number.
 * ------------------------------------------------------------------ */
async function nextReferenceNo(conn, year) {
  await conn.execute(
    `INSERT INTO reference_counter (ref_year, last_number) VALUES (?, LAST_INSERT_ID(1))
     ON DUPLICATE KEY UPDATE last_number = LAST_INSERT_ID(last_number + 1)`,
    [year]
  );
  const [[row]] = await conn.query('SELECT LAST_INSERT_ID() AS n');
  if (row.n > 9999) throw new Error('Reference numbers for this year have run out.');
  return `MC-${year}-${String(row.n).padStart(4, '0')}`;
}

async function insertCase(conn, c) {
  await conn.execute(
    `INSERT INTO feedback_case (reference_no, category, location, description, contact_name, contact_phone,
       contact_email, status, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`,
    [c.referenceNo, c.category, c.location, c.description, c.contactName, c.contactPhone, c.contactEmail, c.submittedAt]
  );
  await insertStatusUpdate(conn, {
    referenceNo: c.referenceNo, newStatus: 'Submitted', replyText: null, assignedTo: null,
    updatedAt: c.submittedAt, recordedBy: null
  });
}

async function insertPhoto(conn, referenceNo, photo) {
  await conn.execute(
    'INSERT INTO feedback_photo (reference_no, mime_type, size_bytes, data) VALUES (?, ?, ?, ?)',
    [referenceNo, photo.mimeType, photo.buffer.length, photo.buffer]
  );
}

async function insertStatusUpdate(conn, u) {
  await conn.execute(
    `INSERT INTO status_update (reference_no, new_status, reply_text, assigned_to, updated_at, recorded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [u.referenceNo, u.newStatus, u.replyText, u.assignedTo, u.updatedAt, u.recordedBy]
  );
}

async function setStatus(conn, referenceNo, status, assignedTo) {
  if (assignedTo === undefined) {
    await conn.execute('UPDATE feedback_case SET status = ? WHERE reference_no = ?', [status, referenceNo]);
  } else {
    await conn.execute('UPDATE feedback_case SET status = ?, assigned_to = ? WHERE reference_no = ?',
      [status, assignedTo, referenceNo]);
  }
}

async function setWorkCompleted(conn, referenceNo, at, note) {
  await conn.execute(
    'UPDATE feedback_case SET work_completed_at = ?, work_completed_note = ? WHERE reference_no = ?',
    [at, note, referenceNo]
  );
}

/* ------------------------------------------------------------------
 * Reading cases
 * ------------------------------------------------------------------ */

const CASE_COLUMNS = `
  c.reference_no AS referenceNo, c.category, c.location, c.description,
  c.contact_name AS contactName, c.contact_phone AS contactPhone, c.contact_email AS contactEmail,
  c.status, c.submitted_at AS submittedAt, c.assigned_to AS assignedToId,
  c.work_completed_at AS workCompletedAt, c.work_completed_note AS workCompletedNote,
  s.name AS supervisorName, s.work_zone AS supervisorZone,
  (p.reference_no IS NOT NULL) AS hasPhoto`;

const CASE_FROM = `
  FROM feedback_case c
  LEFT JOIN staff_user s ON s.staff_id = c.assigned_to
  LEFT JOIN feedback_photo p ON p.reference_no = c.reference_no`;

function toCase(row) {
  if (!row) return null;
  return {
    referenceNo: row.referenceNo,
    category: row.category,
    location: row.location,
    description: row.description,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    status: row.status,
    submittedAt: row.submittedAt,
    assignedToId: row.assignedToId,
    assignedTo: supervisorName(row.supervisorName, row.supervisorZone),
    workCompletedAt: row.workCompletedAt,
    workCompletedNote: row.workCompletedNote,
    hasPhoto: Boolean(row.hasPhoto)
  };
}

/** Finds one case. With conn and forUpdate, locks the row until the transaction ends. */
async function findCase(referenceNo, { conn, forUpdate } = {}) {
  const db = conn || pool;
  const [rows] = await db.execute(
    `SELECT ${CASE_COLUMNS} ${CASE_FROM} WHERE c.reference_no = ?${forUpdate ? ' FOR UPDATE' : ''}`,
    [referenceNo]
  );
  return toCase(rows[0]);
}

/** Status history, oldest first, with the names of the staff involved. */
async function listUpdates(referenceNo) {
  const [rows] = await pool.execute(
    `SELECT u.update_id AS updateId, u.new_status AS newStatus, u.reply_text AS replyText,
            u.updated_at AS updatedAt, r.name AS recordedByName,
            a.name AS assignedName, a.work_zone AS assignedZone
     FROM status_update u
     LEFT JOIN staff_user r ON r.staff_id = u.recorded_by
     LEFT JOIN staff_user a ON a.staff_id = u.assigned_to
     WHERE u.reference_no = ?
     ORDER BY u.updated_at, u.update_id`,
    [referenceNo]
  );
  return rows.map((u) => ({
    updateId: u.updateId,
    newStatus: u.newStatus,
    replyText: u.replyText,
    assignedTo: supervisorName(u.assignedName, u.assignedZone),
    updatedAt: u.updatedAt,
    recordedByName: u.recordedByName || null
  }));
}

/**
 * Case summaries for the staff dashboard, newest first (FR12).
 * filters: status, category, q (reference, location or name), assignedTo (supervisor id)
 */
async function listSummaries({ status, category, q, assignedTo } = {}) {
  const conditions = [];
  const params = [];
  if (status) { conditions.push('c.status = ?'); params.push(status); }
  if (category) { conditions.push('c.category = ?'); params.push(category); }
  if (assignedTo) { conditions.push('c.assigned_to = ?'); params.push(assignedTo); }
  if (q) {
    // Escape LIKE wildcards so "%" and "_" in the search box are matched as text
    const like = `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    conditions.push('(c.reference_no LIKE ? OR c.location LIKE ? OR c.contact_name LIKE ?)');
    params.push(like, like, like);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT ${CASE_COLUMNS} ${CASE_FROM} ${where} ORDER BY c.submitted_at DESC, c.reference_no DESC`,
    params
  );
  return rows.map(toCase);
}

/** Public view for the Track page: no contact details, no staff names (NFR07). */
async function findPublicStatus(referenceNo) {
  const [rows] = await pool.execute(
    `SELECT reference_no AS referenceNo, category, location, status, submitted_at AS submittedAt
     FROM feedback_case WHERE reference_no = ?`,
    [referenceNo]
  );
  if (!rows[0]) return null;
  const [history] = await pool.execute(
    `SELECT new_status AS newStatus, reply_text AS replyText, updated_at AS updatedAt
     FROM status_update WHERE reference_no = ? ORDER BY updated_at, update_id`,
    [referenceNo]
  );
  return { ...rows[0], history };
}

async function findPhoto(referenceNo) {
  const [rows] = await pool.execute(
    'SELECT mime_type AS mimeType, data FROM feedback_photo WHERE reference_no = ?',
    [referenceNo]
  );
  return rows[0] || null;
}

module.exports = {
  nextReferenceNo, insertCase, insertPhoto, insertStatusUpdate, setStatus, setWorkCompleted,
  findCase, listUpdates, listSummaries, findPublicStatus, findPhoto
};
