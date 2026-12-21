/*
 * Date helpers. The server runs in UTC (Railway), but "today" for road
 * closures and the construction schedule means today in Malaysia.
 */
const env = require('../config/env');

const ymdFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
});

/** Today's date in Malaysia as YYYY-MM-DD. */
function todayYMD(now = new Date()) {
  return ymdFormat.format(now);
}

/** Adds n days to a YYYY-MM-DD date. */
function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The current year in Malaysia (used in reference numbers). */
function currentYear(now = new Date()) {
  return Number(todayYMD(now).slice(0, 4));
}

/** A Malaysian local date and time (UTC+8, no daylight saving) as a Date. */
function malaysiaDateTime(ymd, hh, mm = 0) {
  const pad = (v) => String(v).padStart(2, '0');
  return new Date(`${ymd}T${pad(hh)}:${pad(mm)}:00+08:00`);
}

module.exports = { todayYMD, addDays, currentYear, malaysiaDateTime };
