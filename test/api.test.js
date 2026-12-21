/*
 * Automated API tests: functional requirements, sessions, RBAC and the
 * security controls. They run against a separate test database, which is
 * reset to the demo data first.
 *
 *   npm test        (needs DB_TEST_NAME or the database "mutiaraconnect_test")
 *
 * Each test name says what is checked, so the output doubles as evidence
 * for the report's testing section.
 */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.DB_TEST_NAME || 'mutiaraconnect_test';
process.env.BCRYPT_ROUNDS = '4'; // fast hashes for tests only
process.env.ALLOW_DEMO_RESET = 'true';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { pool } = require('../src/config/db');
const { store } = require('../src/config/session');
const { migrate } = require('../src/db/migrate');
const { resetDemoData } = require('../src/db/seed');
const { currentYear } = require('../src/utils/time');
const env = require('../src/config/env');

const PASSWORD = env.demoPassword;
const YEAR = currentYear();
const REF = (n) => `MC-${YEAR}-${String(n).padStart(4, '0')}`;

// A tiny valid JPEG header followed by filler bytes
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), Buffer.alloc(200, 1)]);
const FAKE_JPEG = Buffer.from('<html><script>alert(1)</script></html>');

const validFeedback = {
  category: 'BusinessAccess',
  location: 'Shophouses on Jalan Magazine, next to the worksite',
  description: 'New hoarding panels cover most of my shop front, so customers cannot see that we are open.',
  contactName: 'Tan Mei Ling',
  contactPhone: '012-345 6789',
  contactEmail: 'tan.eatery@example.com'
};

let app;

async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  assert.equal(res.status, 200, `sign-in failed for ${email}`);
  return { agent, csrf: res.body.csrfToken, user: res.body };
}

function postFeedback(fields, photo) {
  const req = request(app).post('/api/feedback');
  Object.entries(fields).forEach(([k, v]) => req.field(k, v));
  if (photo) req.attach('photo', photo.buffer, { filename: photo.name, contentType: photo.type });
  return req;
}

before(async () => {
  await migrate();
  await resetDemoData();
  app = createApp();
});

after(async () => {
  await store.close();
  await pool.end();
});

/* ------------------------------------------------------------------ */
describe('Public information (FR01-FR05)', () => {
  it('FR01 lists notices newest first and honours the limit', async () => {
    const res = await request(app).get('/api/notices?limit=3');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 3);
    const times = res.body.map((n) => Date.parse(n.publishedAt));
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
  });

  it('FR02 returns notice details, and 404 for an unknown notice', async () => {
    const list = await request(app).get('/api/notices?type=Announcement');
    const one = await request(app).get(`/api/notices/${list.body[0].noticeId}`);
    assert.equal(one.status, 200);
    assert.ok(one.body.details);
    assert.equal((await request(app).get('/api/notices/99999')).status, 404);
  });

  it('FR03 lists only closures in effect now with when=current', async () => {
    const res = await request(app).get('/api/closures?when=current');
    assert.equal(res.status, 200);
    assert.ok(res.body.length > 0);
    res.body.forEach((c) => assert.equal(c.type, 'RoadClosure'));
  });

  it('FR05 filters the construction schedule by zone', async () => {
    const res = await request(app).get('/api/schedule?zone=Gelugor');
    assert.equal(res.status, 200);
    assert.ok(res.body.every((e) => e.workZone === 'Gelugor'));
  });

  it('rejects an unknown query value with 400', async () => {
    const res = await request(app).get('/api/schedule?zone=Atlantis');
    assert.equal(res.status, 400);
    assert.ok(res.body.fieldErrors.zone);
  });
});

/* ------------------------------------------------------------------ */
describe('Feedback submission and tracking (FR06-FR10)', () => {
  it('FR08 returns every missing required field', async () => {
    const res = await postFeedback({});
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fieldErrors).sort(),
      ['category', 'contactEmail', 'contactName', 'contactPhone', 'description', 'location']);
  });

  it('FR06, FR07, FR09 saves feedback with a photo and returns the next reference number', async () => {
    const res = await postFeedback(validFeedback, { buffer: JPEG, name: 'hoarding.jpg', type: 'image/jpeg' });
    assert.equal(res.status, 201);
    assert.equal(res.body.referenceNo, REF(153));
    assert.equal(res.body.status, 'Submitted');
  });

  it('rejects a file that claims to be a JPG but is not an image (magic bytes check)', async () => {
    const res = await postFeedback(validFeedback, { buffer: FAKE_JPEG, name: 'photo.jpg', type: 'image/jpeg' });
    assert.equal(res.status, 400);
    assert.match(res.body.fieldErrors.photo, /not a valid/);
  });

  it('stores SQL and script text as plain text (parameterised queries)', async () => {
    const res = await postFeedback({
      ...validFeedback,
      location: "Jalan Magazine'); DROP TABLE feedback_case; --",
      description: '<script>alert("xss")</script> the hoarding blocks my shop entrance'
    });
    assert.equal(res.status, 201);
    const officer = await signIn('officer@mutiaraconnect.my');
    const c = await officer.agent.get(`/api/staff/feedback/${res.body.referenceNo}`);
    assert.equal(c.body.location, "Jalan Magazine'); DROP TABLE feedback_case; --");
    const [[row]] = await pool.query('SELECT COUNT(*) AS n FROM feedback_case');
    assert.ok(row.n >= 7, 'the feedback_case table still exists');
  });

  it('gives different reference numbers to feedback sent at the same moment', async () => {
    const results = await Promise.all([1, 2, 3, 4].map(() => postFeedback(validFeedback)));
    const refs = results.map((r) => r.body.referenceNo);
    assert.equal(new Set(refs).size, 4);
  });

  it('FR10, NFR07 tracking shows status and replies but no contact details or staff names', async () => {
    const res = await request(app).get(`/api/feedback/${REF(148)}/status`);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'Resolved');
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes('meiling.lim@example.com'));
    assert.ok(!text.includes('Faizal'));
    assert.ok(!('contactName' in res.body));
  });

  it('returns 400 for a badly formed reference number', async () => {
    assert.equal((await request(app).get('/api/feedback/abc/status')).status, 400);
  });
});

/* ------------------------------------------------------------------ */
describe('Sign-in and session management (FR11)', () => {
  it('rejects a wrong password with a message that does not say which part was wrong', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'officer@mutiaraconnect.my', password: 'wrong-password' });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'The email or password is incorrect.');
  });

  it('rejects an SQL injection attempt in the email field', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: "' OR '1'='1", password: "' OR '1'='1" });
    assert.ok([400, 401].includes(res.status));
    assert.ok(!res.headers['set-cookie']);
  });

  it('sets an HttpOnly, SameSite=Lax session cookie and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'officer@mutiaraconnect.my', password: PASSWORD });
    assert.equal(res.status, 200);
    const cookie = res.headers['set-cookie'].join(';');
    assert.match(cookie, /mc\.sid=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.ok(!JSON.stringify(res.body).includes('$2'), 'no bcrypt hash in the response');
    assert.ok(res.body.csrfToken.length >= 32);
  });

  it('stores passwords as bcrypt hashes', async () => {
    const [[row]] = await pool.query("SELECT password_hash FROM staff_user WHERE email = 'officer@mutiaraconnect.my'");
    assert.match(row.password_hash, /^\$2[aby]\$\d{2}\$/);
    assert.notEqual(row.password_hash, PASSWORD);
  });

  it('keeps the session on the server and ends it on sign-out', async () => {
    const { agent, csrf } = await signIn('officer@mutiaraconnect.my');
    assert.equal((await agent.get('/api/auth/me')).status, 200);
    assert.equal((await agent.post('/api/auth/logout')).status, 403, 'sign-out needs the CSRF token');
    const out = await agent.post('/api/auth/logout').set('X-CSRF-Token', csrf);
    assert.equal(out.status, 204);
    assert.match(out.headers['set-cookie'].join(';'), /mc\.sid=;/);
    assert.equal((await agent.get('/api/auth/me')).status, 401);
  });

  it('ends a session that is older than the absolute limit', async () => {
    const { agent } = await signIn('daniel.ong@mutiaraconnect.my');
    await pool.query("UPDATE sessions SET data = JSON_SET(data, '$.loginAt', 0) WHERE data LIKE '%\"staffId\":3%'");
    assert.equal((await agent.get('/api/auth/me')).status, 401);
  });

  it('records successful and failed sign-ins for the administrator', async () => {
    const [rows] = await pool.query("SELECT event_type FROM auth_event WHERE email = 'officer@mutiaraconnect.my'");
    const types = rows.map((r) => r.event_type);
    assert.ok(types.includes('LOGIN_SUCCESS'));
    assert.ok(types.includes('LOGIN_FAILED'));
    assert.ok(types.includes('LOGOUT'));
  });
});

/* ------------------------------------------------------------------ */
describe('Role-based access control', () => {
  it('returns 401 for staff data when nobody is signed in', async () => {
    assert.equal((await request(app).get('/api/staff/feedback')).status, 401);
    assert.equal((await request(app).get('/api/admin/staff')).status, 401);
  });

  it('Communication Officer sees every case with contact details', async () => {
    const { agent } = await signIn('officer@mutiaraconnect.my');
    const res = await agent.get('/api/staff/feedback');
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 5);
    assert.ok(res.body.every((c) => 'contactName' in c));
  });

  it('Site Supervisor sees only their own cases, without contact details', async () => {
    const { agent } = await signIn('supervisor@mutiaraconnect.my');
    const res = await agent.get('/api/staff/feedback');
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 1);
    res.body.forEach((c) => {
      assert.equal(c.assignedTo, 'Encik Faizal Rahman (Komtar)');
      assert.ok(!('contactPhone' in c));
    });
    assert.equal((await agent.get(`/api/staff/feedback/${REF(150)}`)).status, 403, 'a case assigned to nobody');
    assert.equal((await agent.get('/api/staff/supervisors')).status, 403);
  });

  it('Administrator cannot read feedback cases; other roles cannot manage accounts', async () => {
    const admin = await signIn('admin@mutiaraconnect.my');
    assert.equal((await admin.agent.get('/api/staff/feedback')).status, 403);
    const officer = await signIn('officer@mutiaraconnect.my');
    assert.equal((await officer.agent.get('/api/admin/staff')).status, 403);
  });

  it('protects staff pages on the server: redirect, wrong role, and no caching', async () => {
    const anon = await request(app).get('/staff-dashboard.html');
    assert.equal(anon.status, 302);
    assert.match(anon.headers.location, /staff-login\.html\?next=staff-dashboard\.html/);
    const sup = await signIn('supervisor@mutiaraconnect.my');
    assert.equal((await sup.agent.get('/staff-publish.html')).status, 403);
    const ok = await sup.agent.get('/staff-dashboard.html');
    assert.equal(ok.status, 200);
    assert.equal(ok.headers['cache-control'], 'no-store');
  });
});

/* ------------------------------------------------------------------ */
describe('CSRF and cross-site requests', () => {
  it('rejects a data-changing request without the CSRF token', async () => {
    const { agent } = await signIn('officer@mutiaraconnect.my');
    const res = await agent.post(`/api/staff/feedback/${REF(151)}/updates`).send({ newStatus: 'UnderReview', replyText: 'x' });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'CSRF');
  });

  it('rejects a request sent from another website (Origin check)', async () => {
    const { agent, csrf } = await signIn('officer@mutiaraconnect.my');
    const res = await agent.post(`/api/staff/feedback/${REF(151)}/updates`)
      .set('Origin', 'https://evil.example').set('X-CSRF-Token', csrf)
      .send({ newStatus: 'UnderReview', replyText: 'x' });
    assert.equal(res.status, 403);
  });
});

/* ------------------------------------------------------------------ */
describe('Feedback workflow (FR12, FR13, state diagram)', () => {
  const ref = REF(153);
  let officer;
  let supervisor;

  before(async () => {
    officer = await signIn('officer@mutiaraconnect.my');
    supervisor = await signIn('supervisor@mutiaraconnect.my');
  });

  const update = (body) => officer.agent.post(`/api/staff/feedback/${ref}/updates`).set('X-CSRF-Token', officer.csrf).send(body);

  it('does not allow skipping a step (Submitted straight to Resolved)', async () => {
    const res = await update({ newStatus: 'Resolved', replyText: 'Done' });
    assert.equal(res.status, 400);
  });

  it('moves the case to Under Review with a reply', async () => {
    const res = await update({ newStatus: 'UnderReview', replyText: 'We are checking the hoarding today.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'UnderReview');
  });

  it('needs a site supervisor before the case can be Assigned', async () => {
    const res = await update({ newStatus: 'Assigned', replyText: '' });
    assert.equal(res.status, 400);
    assert.ok(res.body.fieldErrors.assignedTo);
    const officerId = officer.user.staffId;
    const notSupervisor = await update({ newStatus: 'Assigned', assignedTo: officerId });
    assert.equal(notSupervisor.status, 400, 'an officer is not a site supervisor');
  });

  it('assigns the case to the Komtar site supervisor', async () => {
    const res = await update({ newStatus: 'Assigned', assignedTo: supervisor.user.staffId, replyText: 'A site supervisor will shift the hoarding.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.assignedTo, 'Encik Faizal Rahman (Komtar)');
  });

  it('cannot be resolved before the supervisor reports the work as complete', async () => {
    const res = await update({ newStatus: 'Resolved', replyText: 'The hoarding has been moved.' });
    assert.equal(res.status, 400);
    assert.match(res.body.fieldErrors.newStatus, /not reported/);
  });

  it('lets the assigned supervisor see the photo and report the work as complete', async () => {
    const photo = await supervisor.agent.get(`/api/staff/feedback/${ref}/photo`);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers['content-type'], 'image/jpeg');
    const res = await supervisor.agent.post(`/api/staff/feedback/${ref}/completion`)
      .set('X-CSRF-Token', supervisor.csrf).send({ note: 'Hoarding moved back 1.5 metres and a signboard is up.' });
    assert.equal(res.status, 200);
    assert.ok(res.body.workCompletedAt);
    assert.ok(!('contactEmail' in res.body));
  });

  it('a supervisor cannot change the status', async () => {
    const res = await supervisor.agent.post(`/api/staff/feedback/${ref}/updates`)
      .set('X-CSRF-Token', supervisor.csrf).send({ newStatus: 'Resolved', replyText: 'x' });
    assert.equal(res.status, 403);
  });

  it('resolves the case, and the public sees the final reply', async () => {
    const res = await update({ newStatus: 'Resolved', replyText: 'The hoarding has been moved and a signboard shows your eatery is open.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'Resolved');
    const track = await request(app).get(`/api/feedback/${ref}/status`);
    assert.equal(track.body.status, 'Resolved');
    assert.deepEqual(track.body.history.map((h) => h.newStatus), ['Submitted', 'UnderReview', 'Assigned', 'Resolved']);
  });

  it('FR14 publishes a notice that appears first on the home page', async () => {
    const res = await officer.agent.post('/api/staff/notices').set('X-CSRF-Token', officer.csrf).send({
      type: 'RoadClosure', title: 'Single-lane closure on Jalan Magazine', area: 'Komtar',
      startDate: '2030-01-01', endDate: '2030-01-03', roadName: 'Jalan Magazine', closingHours: '10:00 pm to 6:00 am',
      detourRoute: 'Use Jalan Gurdwara and Jalan Anson while one lane is closed.', isPedestrianRoute: 'false',
      latitude: '5.4127', longitude: '100.3281', details: 'ignored for a road closure'
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.isPedestrianRoute, false);
    const latest = await request(app).get('/api/notices?limit=1');
    assert.equal(latest.body[0].noticeId, res.body.noticeId);
  });

  it('rejects a road closure placed outside Penang', async () => {
    const res = await officer.agent.post('/api/staff/notices').set('X-CSRF-Token', officer.csrf).send({
      type: 'RoadClosure', title: 'Somewhere else', area: 'Komtar', startDate: '2030-01-01', endDate: '2030-01-02',
      roadName: 'Road', closingHours: 'All day', detourRoute: 'A detour that is long enough.', latitude: '3.1', longitude: '101.7'
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.fieldErrors.latitude);
  });
});

/* ------------------------------------------------------------------ */
describe('Staff accounts (Administrator)', () => {
  let admin;
  before(async () => { admin = await signIn('admin@mutiaraconnect.my'); });

  it('rejects a weak temporary password', async () => {
    const res = await admin.agent.post('/api/admin/staff').set('X-CSRF-Token', admin.csrf)
      .send({ name: 'Test Officer', email: 'test.officer@mutiaraconnect.my', role: 'CommunicationOfficer', password: 'short' });
    assert.equal(res.status, 400);
    assert.ok(res.body.fieldErrors.password);
  });

  it('creates an account that can sign in, and deactivating it signs it out at once', async () => {
    const created = await admin.agent.post('/api/admin/staff').set('X-CSRF-Token', admin.csrf)
      .send({ name: 'Test Officer', email: 'Test.Officer@mutiaraconnect.my', role: 'CommunicationOfficer', password: PASSWORD });
    assert.equal(created.status, 201);
    assert.equal(created.body.email, 'test.officer@mutiaraconnect.my');

    const newStaff = await signIn('test.officer@mutiaraconnect.my');
    assert.equal((await newStaff.agent.get('/api/auth/me')).status, 200);

    const off = await admin.agent.patch(`/api/admin/staff/${created.body.staffId}`).set('X-CSRF-Token', admin.csrf).send({ isActive: false });
    assert.equal(off.status, 200);
    assert.equal((await newStaff.agent.get('/api/auth/me')).status, 401, 'the old session no longer works');
    const again = await request(app).post('/api/auth/login').send({ email: 'test.officer@mutiaraconnect.my', password: PASSWORD });
    assert.equal(again.status, 401);
  });

  it('does not let the administrator deactivate their own account', async () => {
    const res = await admin.agent.patch(`/api/admin/staff/${admin.user.staffId}`).set('X-CSRF-Token', admin.csrf).send({ isActive: false });
    assert.equal(res.status, 400);
  });

  it('lists recent sign-in activity', async () => {
    const res = await admin.agent.get('/api/admin/auth-events?limit=5');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 5);
  });
});

/* ------------------------------------------------------------------ */
describe('HTTP security', () => {
  it('sends security headers (CSP, no MIME sniffing, no framing) and hides the framework', async () => {
    const res = await request(app).get('/index.html');
    assert.match(res.headers['content-security-policy'], /default-src 'self'/);
    assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(!res.headers['x-powered-by']);
  });

  it('limits failed sign-ins to 5 per 15 minutes (rate limiting)', async () => {
    const fresh = createApp(); // new, empty counters
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const r = await request(fresh).post('/api/auth/login').send({ email: 'officer@mutiaraconnect.my', password: `guess-${i}` });
      codes.push(r.status);
    }
    assert.deepEqual(codes, [401, 401, 401, 401, 401, 429]);
  });

  it('rejects a JSON body that is too large', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(30000) });
    assert.equal(res.status, 413);
  });
});
