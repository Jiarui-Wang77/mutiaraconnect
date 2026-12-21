/*
 * Demo data for the simulation, moved from the Part A sample-data.js into
 * the database. Dates are relative to the day the data is loaded, so the
 * closures and the schedule always look current. Every name, phone number
 * and email address is fictional.
 *
 * After seeding, the next feedback becomes MC-<year>-0153, the number used
 * in the Part A sequence diagram.
 */
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const env = require('../config/env');
const { ROLES } = require('../domain/constants');
const { todayYMD, addDays, malaysiaDateTime, currentYear } = require('../utils/time');

// Child tables first, so foreign keys never point at missing rows
const DATA_TABLES = [
  'auth_event', 'status_update', 'feedback_photo', 'feedback_case', 'reference_counter',
  'announcement', 'road_closure', 'notice', 'schedule_entry', 'staff_user'
];

const STAFF = [
  { key: 'admin', name: 'Farah Lee', email: 'admin@mutiaraconnect.my', role: ROLES.ADMIN },
  { key: 'nurul', name: 'Nurul Aina', email: 'officer@mutiaraconnect.my', role: ROLES.OFFICER },
  { key: 'daniel', name: 'Daniel Ong', email: 'daniel.ong@mutiaraconnect.my', role: ROLES.OFFICER },
  { key: 'faizal', name: 'Encik Faizal Rahman', email: 'supervisor@mutiaraconnect.my', role: ROLES.SUPERVISOR, zone: 'Komtar' },
  { key: 'chong', name: 'Ms Chong Pei Shan', email: 'chong.peishan@mutiaraconnect.my', role: ROLES.SUPERVISOR, zone: 'Jelutong' },
  { key: 'hafiz', name: 'Encik Hafiz Azman', email: 'hafiz.azman@mutiaraconnect.my', role: ROLES.SUPERVISOR, zone: 'Gelugor' },
  { key: 'rohana', name: 'Puan Rohana Ismail', email: 'rohana.ismail@mutiaraconnect.my', role: ROLES.SUPERVISOR, zone: 'Bayan Baru' },
  { key: 'ong', name: 'Mr Ong Kah Seng', email: 'ong.kahseng@mutiaraconnect.my', role: ROLES.SUPERVISOR, zone: 'Bayan Lepas' }
];

function buildData(now) {
  const today = todayYMD(now);
  const ymd = (offset) => addDays(today, offset);
  const at = (offset, hh, mm) => malaysiaDateTime(ymd(offset), hh, mm);
  const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
  const year = currentYear(now);
  const ref = (n) => `MC-${year}-${String(n).padStart(4, '0')}`;

  /* ---------- Notices ---------- */
  const notices = [
    {
      type: 'Announcement', by: 'nurul', publishedAt: at(-14, 9, 0),
      title: 'MutiaraConnect is open for updates and feedback', area: 'All zones', startDate: ymd(-14), endDate: ymd(90),
      details: 'Residents, commuters and business owners along the Mutiara Line can now check road closures and construction schedules in one place.\n\nIf construction affects you, submit feedback with a photo. You will get a reference number so you can follow every step, from review to resolution.',
      contactInfo: 'Community Relations Office, 04-123 4567, community@mutiaraconnect.my'
    },
    {
      type: 'RoadClosure', by: 'nurul', publishedAt: at(-9, 10, 0),
      title: 'Footpath closure along the Gelugor station site', area: 'Gelugor', startDate: ymd(-8), endDate: ymd(14),
      roadName: 'Footpath on Jalan Gelugor (station site frontage)', closingHours: '8:00 am to 10:00 pm',
      detourRoute: 'The footpath in front of the station site is closed during working hours. Pedestrians cross at the signalised crossing and use the footpath on the opposite side of Jalan Gelugor. The crossing has dropped kerbs on both sides for wheelchair users.',
      isPedestrianRoute: true, latitude: 5.3602, longitude: 100.3071
    },
    {
      type: 'RoadClosure', by: 'daniel', publishedAt: at(-7, 15, 30),
      title: 'Night closure of the Jalan Jelutong slip road', area: 'Jelutong', startDate: ymd(7), endDate: ymd(9),
      roadName: 'Lebuhraya Tun Dr Lim Chong Eu slip road to Jalan Jelutong', closingHours: '11:00 pm to 5:00 am, three nights',
      detourRoute: 'The northbound slip road to Jalan Jelutong is closed for viaduct segment works. Drivers should continue to the Jalan Sungai Pinang exit and follow the yellow detour signs back to Jalan Jelutong.',
      isPedestrianRoute: false, latitude: 5.3921, longitude: 100.3238
    },
    {
      type: 'Announcement', by: 'nurul', publishedAt: at(-6, 9, 0),
      title: 'Working hours at the Gelugor station site', area: 'Gelugor', startDate: ymd(-10), endDate: ymd(60),
      details: 'Foundation works at the Gelugor station site run from 8:00 am to 10:00 pm every day. Drilling, piling and other noisy work must stop by 10:00 pm.\n\nIf you hear work outside these hours, check the construction schedule and report it under Noise and Dust so the team can follow up with the contractor.',
      contactInfo: 'Gelugor site office, 04-123 4590, gelugor@mutiaraconnect.my'
    },
    {
      type: 'RoadClosure', by: 'daniel', publishedAt: at(-4, 11, 0),
      title: 'Daytime lane closure on Jalan Mahsuri for utility relocation', area: 'Bayan Baru', startDate: ymd(3), endDate: ymd(12),
      roadName: 'Jalan Mahsuri (eastbound)', closingHours: '9:30 am to 4:30 pm, weekdays',
      detourRoute: 'One eastbound lane is closed between the Bayan Baru market and the Jalan Tengah junction. Traffic continues in a single lane. Lorries and buses should use Jalan Tengah instead. Expect delays around lunch hour.',
      isPedestrianRoute: false, latitude: 5.3246, longitude: 100.2868
    },
    {
      type: 'Announcement', by: 'nurul', publishedAt: at(-3, 9, 15),
      title: 'Shops behind the new hoarding at Jalan Magazine remain open', area: 'Komtar', startDate: ymd(-3), endDate: ymd(30),
      details: 'New hoarding panels were put up along the shophouse row at Jalan Magazine. Every shop in this row is still open for business.\n\nWe are adding signboards with shop names on the hoarding and keeping a clear 1.5 metre path to every entrance. If your entrance or signage is blocked, report it through the feedback form under Business Access and we will review it within one working day.',
      contactInfo: 'Komtar site office, 04-123 4580, komtar@mutiaraconnect.my'
    },
    {
      type: 'RoadClosure', by: 'nurul', publishedAt: at(-2, 10, 0),
      title: 'Pedestrian diversion at the Jalan Magazine bus stop', area: 'Komtar', startDate: ymd(-5), endDate: ymd(20),
      roadName: 'Walkway to the Jalan Magazine bus stop', closingHours: '24 hours',
      detourRoute: 'The walkway leading to the Jalan Magazine bus stop is closed while a utility line is relocated. Pedestrians use the covered temporary path along the shophouse five-foot way to a temporary bus stop 80 metres north. A ramp with handrails on both sides is at the end of the temporary path for wheelchair users and prams.',
      isPedestrianRoute: true, latitude: 5.4127, longitude: 100.3281
    },
    {
      type: 'Announcement', by: 'daniel', publishedAt: at(-1, 16, 0),
      title: 'Community briefing for Bayan Baru residents and businesses', area: 'Bayan Baru', startDate: ymd(6), endDate: ymd(6),
      details: 'The project team will brief residents and business owners on the next three months of work around Jalan Mahsuri, including utility relocation and temporary lane changes.\n\nThe session runs from 8:00 pm to 9:30 pm at the community hall next to the Bayan Baru market. Officers will be there to answer questions and help you submit feedback on the spot.',
      contactInfo: 'Community Relations Office, 04-123 4567, community@mutiaraconnect.my'
    },
    {
      type: 'RoadClosure', by: 'nurul', publishedAt: hoursAgo(3),
      title: 'Night lane closures on Jalan Sultan Azlan Shah for beam lifting', area: 'Bayan Lepas', startDate: ymd(0), endDate: ymd(4),
      roadName: 'Jalan Sultan Azlan Shah (towards Bayan Lepas)', closingHours: '11:00 pm to 5:00 am, five nights',
      detourRoute: 'Two of the three lanes towards Bayan Lepas are closed between the Queensbay junction and the Jalan Tengah junction while viaduct beams are lifted into place. Motorists heading to Bayan Lepas should use Lebuhraya Tun Dr Lim Chong Eu southbound and exit at Jalan Tengah. Allow about 15 extra minutes. Emergency vehicles keep access through the open lane.',
      isPedestrianRoute: false, latitude: 5.3262, longitude: 100.2993
    }
  ];

  /* ---------- Construction schedule (one week back, two weeks ahead) ---------- */
  const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const isWeekday = (date) => weekday(date) >= 1 && weekday(date) <= 5;
  const plan = {
    'Komtar': (d) => (isWeekday(d) ? [['Utility relocation', '09:00', '17:00']] : []),
    'Jelutong': (d, off) => {
      const list = weekday(d) !== 0 ? [['Piling for viaduct columns', '08:00', '19:00']] : [];
      if (off >= 7 && off <= 9) list.push(['Viaduct segment works', '23:00', '05:00']);
      return list;
    },
    'Gelugor': () => [['Station foundation works', '08:00', '22:00']],
    'Bayan Baru': (d) => (isWeekday(d) ? [['Utility relocation', '09:30', '16:30']]
      : weekday(d) === 6 ? [['Road resurfacing', '22:00', '05:00']] : []),
    'Bayan Lepas': (d, off) => {
      const list = [['Pier construction', '08:00', '18:00']];
      if (off >= 0 && off <= 4) list.push(['Viaduct beam lifting', '23:00', '05:00']);
      return list;
    }
  };
  const schedule = [];
  for (let off = -7; off <= 13; off++) {
    const date = ymd(off);
    Object.keys(plan).forEach((zone) => {
      plan[zone](date, off).forEach(([workType, startTime, endTime]) => {
        schedule.push({ zone, workType, date, startTime, endTime });
      });
    });
  }

  /* ---------- Feedback cases and their status history ---------- */
  const cases = [
    {
      ref: ref(148), category: 'PedestrianAccess', location: 'Jalan Magazine bus stop, temporary ramp',
      description: 'The temporary ramp at the end of the diverted walkway is too steep. I use a wheelchair and could not go up without help. Please make the slope gentler.',
      contactName: 'Lim Mei Ling', contactPhone: '012-345 6789', contactEmail: 'meiling.lim@example.com',
      status: 'Resolved', submittedAt: at(-9, 7, 45), assignedTo: 'faizal',
      workCompletedAt: at(-5, 15, 10), workCompletedNote: 'Ramp rebuilt at a gentler slope with handrails on both sides. Checked with a wheelchair user on site.',
      updates: [
        ['Submitted', null, null, at(-9, 7, 45), null],
        ['UnderReview', 'Thank you for reporting this. We are checking the ramp with the site team today.', null, at(-9, 10, 20), 'nurul'],
        ['Assigned', 'The site supervisor will rebuild the ramp with a gentler slope this week.', 'faizal', at(-8, 9, 0), 'nurul'],
        ['Resolved', 'The ramp has been rebuilt with a gentler slope and handrails on both sides. Thank you for helping us make the diversion safer.', null, at(-5, 17, 30), 'nurul']
      ]
    },
    {
      ref: ref(149), category: 'RoadAndTraffic', location: 'Jalan Tengah exit, Lebuhraya Tun Dr Lim Chong Eu',
      description: 'There is no proper detour sign at the Jalan Tengah exit for the night closure. Drivers slow down suddenly to read a small board. It is dangerous at night.',
      contactName: 'Aiman Hakim', contactPhone: '017-222 3344', contactEmail: 'aiman.hakim@example.com',
      status: 'Assigned', submittedAt: at(-2, 23, 40), assignedTo: 'ong',
      updates: [
        ['Submitted', null, null, at(-2, 23, 40), null],
        ['UnderReview', 'We have received your report and are checking the signage plan for the Jalan Tengah exit.', null, at(-1, 8, 50), 'daniel'],
        ['Assigned', 'The site team will put up larger detour signs before the next closure.', 'ong', at(-1, 9, 30), 'daniel']
      ]
    },
    {
      ref: ref(150), category: 'NoiseAndDust', location: 'Gelugor station site, apartments on Jalan Gelugor',
      description: 'Drilling started around 12:30 am and went on for about an hour. The construction schedule says work in Gelugor ends at 10:00 pm.',
      contactName: 'Raj Kumar', contactPhone: '016-555 7788', contactEmail: 'raj.kumar@example.com',
      status: 'UnderReview', submittedAt: at(-1, 0, 52),
      updates: [
        ['Submitted', null, null, at(-1, 0, 52), null],
        ['UnderReview', 'We are checking last night’s site log with the contractor and will update you within two working days.', null, at(-1, 10, 15), 'nurul']
      ]
    },
    {
      ref: ref(151), category: 'Others', location: 'Jalan Mahsuri, outside the Bayan Baru worksite exit',
      description: 'Mud from lorries leaving the worksite covers the road after rain. Motorcycles are slipping near the exit.',
      contactName: 'Siti Aminah', contactPhone: '019-876 5432', contactEmail: 'siti.aminah@example.com',
      status: 'Submitted', submittedAt: hoursAgo(5),
      updates: [['Submitted', null, null, hoursAgo(5), null]]
    },
    {
      ref: ref(152), category: 'BusinessAccess', location: 'Shoplots on Jalan Mahsuri, Bayan Baru',
      description: 'Stacked barriers block the loading bay behind our shop, so delivery lorries cannot unload in the morning.',
      contactName: 'Kelvin Teoh', contactPhone: '012-777 1188', contactEmail: 'kelvin.teoh@example.com',
      status: 'Submitted', submittedAt: hoursAgo(2),
      updates: [['Submitted', null, null, hoursAgo(2), null]]
    }
  ];

  return { year, notices, schedule, cases, lastReference: 152 };
}

/** Deletes every row in the data tables and resets the AUTO_INCREMENT ids. */
async function clearData(conn) {
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of DATA_TABLES) {
    await conn.query(`TRUNCATE TABLE ${table}`); // fixed table names from the list above
  }
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
}

/** Inserts the demo data. Returns the demo accounts for the console. */
async function insertDemoData(conn, now = new Date()) {
  if (!env.demoPassword) {
    throw new Error('Set DEMO_PASSWORD before loading the demo data in production.');
  }
  const data = buildData(now);
  const ids = {};

  for (const s of STAFF) {
    const hash = await bcrypt.hash(env.demoPassword, env.bcryptRounds); // each hash gets its own salt
    const [r] = await conn.execute(
      'INSERT INTO staff_user (name, email, password_hash, role, work_zone, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [s.name, s.email, hash, s.role, s.zone || null, now]
    );
    ids[s.key] = r.insertId;
  }

  for (const n of data.notices) {
    const [r] = await conn.execute(
      'INSERT INTO notice (type, title, area, start_date, end_date, published_at, published_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [n.type, n.title, n.area, n.startDate, n.endDate, n.publishedAt, ids[n.by]]
    );
    if (n.type === 'RoadClosure') {
      await conn.execute(
        'INSERT INTO road_closure (notice_id, road_name, closing_hours, detour_route, is_pedestrian_route, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [r.insertId, n.roadName, n.closingHours, n.detourRoute, n.isPedestrianRoute ? 1 : 0, n.latitude, n.longitude]
      );
    } else {
      await conn.execute(
        'INSERT INTO announcement (notice_id, details, contact_info) VALUES (?, ?, ?)',
        [r.insertId, n.details, n.contactInfo]
      );
    }
  }

  for (const e of data.schedule) {
    await conn.execute(
      'INSERT INTO schedule_entry (work_zone, work_type, work_date, start_time, end_time) VALUES (?, ?, ?, ?, ?)',
      [e.zone, e.workType, e.date, e.startTime, e.endTime]
    );
  }

  for (const c of data.cases) {
    await conn.execute(
      `INSERT INTO feedback_case (reference_no, category, location, description, contact_name, contact_phone, contact_email,
         status, assigned_to, work_completed_at, work_completed_note, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.ref, c.category, c.location, c.description, c.contactName, c.contactPhone, c.contactEmail,
        c.status, c.assignedTo ? ids[c.assignedTo] : null, c.workCompletedAt || null, c.workCompletedNote || null, c.submittedAt]
    );
    for (const [newStatus, replyText, assignedTo, updatedAt, by] of c.updates) {
      await conn.execute(
        'INSERT INTO status_update (reference_no, new_status, reply_text, assigned_to, updated_at, recorded_by) VALUES (?, ?, ?, ?, ?, ?)',
        [c.ref, newStatus, replyText, assignedTo ? ids[assignedTo] : null, updatedAt, by ? ids[by] : null]
      );
    }
  }

  await conn.execute('INSERT INTO reference_counter (ref_year, last_number) VALUES (?, ?)', [data.year, data.lastReference]);

  return STAFF.map((s) => ({ email: s.email, role: s.role }));
}

/** Clears the data tables and loads the demo data again. */
async function resetDemoData(now = new Date()) {
  const conn = await pool.getConnection();
  try {
    await clearData(conn);
    return await insertDemoData(conn, now);
  } finally {
    conn.release();
  }
}

/** Loads the demo data only if there are no staff accounts yet. */
async function seedIfEmpty() {
  const [[row]] = await pool.query('SELECT COUNT(*) AS n FROM staff_user');
  if (row.n > 0) return null;
  return resetDemoData();
}

module.exports = { resetDemoData, seedIfEmpty };
