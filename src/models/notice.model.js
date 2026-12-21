/*
 * Notice data access. Announcement and RoadClosure share the notice table
 * and keep their own fields in announcement and road_closure (the abstract
 * Notice class and its two subclasses in the class diagram).
 */
const { pool, withTransaction } = require('../config/db');

const SELECT_NOTICE = `
  SELECT n.notice_id AS noticeId, n.type, n.title, n.area,
         DATE_FORMAT(n.start_date, '%Y-%m-%d') AS startDate,
         DATE_FORMAT(n.end_date, '%Y-%m-%d') AS endDate,
         n.published_at AS publishedAt,
         a.details, a.contact_info AS contactInfo,
         r.road_name AS roadName, r.closing_hours AS closingHours, r.detour_route AS detourRoute,
         r.is_pedestrian_route AS isPedestrianRoute, r.latitude, r.longitude
  FROM notice n
  LEFT JOIN announcement a ON a.notice_id = n.notice_id
  LEFT JOIN road_closure r ON r.notice_id = n.notice_id`;

function toNotice(row) {
  if (!row) return null;
  const base = {
    noticeId: String(row.noticeId),
    type: row.type,
    title: row.title,
    area: row.area,
    startDate: row.startDate,
    endDate: row.endDate,
    publishedAt: row.publishedAt
  };
  if (row.type === 'RoadClosure') {
    return {
      ...base,
      roadName: row.roadName,
      closingHours: row.closingHours,
      detourRoute: row.detourRoute,
      isPedestrianRoute: Boolean(row.isPedestrianRoute),
      latitude: row.latitude,
      longitude: row.longitude
    };
  }
  return { ...base, details: row.details, contactInfo: row.contactInfo };
}

/** Newest first (FR01). limit is a whole number from 1 to 50, checked by the route. */
async function list({ type, limit }) {
  const where = type ? 'WHERE n.type = ?' : '';
  const params = type ? [type] : [];
  let sql = `${SELECT_NOTICE} ${where} ORDER BY n.published_at DESC, n.notice_id DESC`;
  if (limit) {
    sql += ' LIMIT ?';
    params.push(limit);
  }
  const [rows] = await pool.query(sql, params);
  return rows.map(toNotice);
}

async function findById(noticeId) {
  const [rows] = await pool.execute(`${SELECT_NOTICE} WHERE n.notice_id = ?`, [noticeId]);
  return toNotice(rows[0]);
}

/**
 * Road closures that have not ended (FR03).
 * when: 'all' | 'current' (started) | 'upcoming' (not started yet)
 */
async function listClosures({ when, today }) {
  let sql = `${SELECT_NOTICE} WHERE n.type = 'RoadClosure' AND n.end_date >= ?`;
  const params = [today];
  if (when === 'current') { sql += ' AND n.start_date <= ?'; params.push(today); }
  if (when === 'upcoming') { sql += ' AND n.start_date > ?'; params.push(today); }
  sql += ` ORDER BY n.start_date,
           FIELD(n.area, 'Komtar', 'Jelutong', 'Gelugor', 'Bayan Baru', 'Bayan Lepas'), n.notice_id`;
  const [rows] = await pool.execute(sql, params);
  return rows.map(toNotice);
}

/** Inserts the notice and its subtype row in one transaction (FR14). */
async function create(data, staffId) {
  const noticeId = await withTransaction(async (conn) => {
    const [r] = await conn.execute(
      'INSERT INTO notice (type, title, area, start_date, end_date, published_at, published_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [data.type, data.title, data.area, data.startDate, data.endDate, new Date(), staffId]
    );
    if (data.type === 'RoadClosure') {
      await conn.execute(
        `INSERT INTO road_closure (notice_id, road_name, closing_hours, detour_route, is_pedestrian_route, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.insertId, data.roadName, data.closingHours, data.detourRoute, data.isPedestrianRoute ? 1 : 0, data.latitude, data.longitude]
      );
    } else {
      await conn.execute(
        'INSERT INTO announcement (notice_id, details, contact_info) VALUES (?, ?, ?)',
        [r.insertId, data.details, data.contactInfo]
      );
    }
    return r.insertId;
  });
  return findById(noticeId);
}

module.exports = { list, findById, listClosures, create };
