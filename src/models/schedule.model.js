/*
 * ScheduleEntry data access (FR05).
 */
const { pool } = require('../config/db');

async function list({ zone, from, to }) {
  const conditions = [];
  const params = [];
  if (zone) { conditions.push('work_zone = ?'); params.push(zone); }
  if (from) { conditions.push('work_date >= ?'); params.push(from); }
  if (to) { conditions.push('work_date <= ?'); params.push(to); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await pool.execute(
    `SELECT CONCAT('SE', LPAD(entry_id, 4, '0')) AS entryId, work_zone AS workZone, work_type AS workType,
            DATE_FORMAT(work_date, '%Y-%m-%d') AS workDate,
            TIME_FORMAT(start_time, '%H:%i') AS startTime,
            TIME_FORMAT(end_time, '%H:%i') AS endTime
     FROM schedule_entry ${where}
     ORDER BY work_date, FIELD(work_zone, 'Komtar', 'Jelutong', 'Gelugor', 'Bayan Baru', 'Bayan Lepas'), start_time`,
    params
  );
  return rows;
}

module.exports = { list };
