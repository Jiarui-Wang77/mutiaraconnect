/*
 * The REST API under /api. Each route lists its guards in order:
 *   rate limit -> sign-in -> role -> CSRF token -> validation -> handler
 *
 * Public (no sign-in)
 *   GET  /api/notices?type=&limit=                     FR01
 *   GET  /api/notices/:noticeId                        FR02, FR04
 *   GET  /api/closures?when=all|current|upcoming       FR03
 *   GET  /api/schedule?zone=&from=&to=                 FR05
 *   POST /api/feedback   (multipart, optional photo)   FR06-FR09
 *   GET  /api/feedback/:referenceNo/status             FR10, NFR07
 * Sign-in
 *   POST /api/auth/login                               FR11
 *   POST /api/auth/logout                              (CSRF)
 *   GET  /api/auth/me
 * Staff
 *   GET  /api/staff/feedback                           Officer, Supervisor (own cases)   FR12
 *   GET  /api/staff/feedback/:referenceNo              Officer, Supervisor (own cases)   FR12
 *   GET  /api/staff/feedback/:referenceNo/photo        Officer, Supervisor (own cases)
 *   POST /api/staff/feedback/:referenceNo/updates      Officer                           FR13
 *   POST /api/staff/feedback/:referenceNo/completion   Supervisor (own cases)
 *   GET  /api/staff/supervisors                        Officer
 *   POST /api/staff/notices                            Officer                           FR14
 * Administrator
 *   GET   /api/admin/staff
 *   POST  /api/admin/staff
 *   PATCH /api/admin/staff/:staffId
 *   GET   /api/admin/auth-events?limit=
 *   POST  /api/admin/demo-reset                        only when ALLOW_DEMO_RESET=true
 */
const express = require('express');
const { validate } = require('../middleware/validate');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { photoUpload } = require('../middleware/upload');
const { ROLES } = require('../domain/constants');
const v = require('../validators/public.validators');
const sv = require('../validators/staff.validators');
const pub = require('../controllers/public.controller');
const auth = require('../controllers/auth.controller');
const staff = require('../controllers/staff.controller');
const admin = require('../controllers/admin.controller');

const { OFFICER, SUPERVISOR, ADMIN } = ROLES;

function createApiRouter({ loginLimiter, feedbackLimiter }) {
  const api = express.Router();

  /* ---------- Public ---------- */
  api.get('/notices', v.listNotices, validate, pub.listNotices);
  api.get('/notices/:noticeId', v.noticeId, validate, pub.getNotice);
  api.get('/closures', v.listClosures, validate, pub.listClosures);
  api.get('/schedule', v.listSchedule, validate, pub.listSchedule);
  api.post('/feedback', feedbackLimiter, photoUpload, v.submitFeedback, validate, pub.submitFeedback);
  api.get('/feedback/:referenceNo/status', v.referenceNo, validate, pub.trackFeedback);

  /* ---------- Sign-in ---------- */
  api.post('/auth/login', loginLimiter, sv.login, validate, auth.login);
  api.post('/auth/logout', requireLogin, requireCsrf, auth.logout);
  api.get('/auth/me', requireLogin, auth.me);

  /* ---------- Staff ---------- */
  const staffApi = express.Router();
  staffApi.use(requireLogin, requireCsrf, (req, res, next) => {
    res.set('Cache-Control', 'no-store'); // personal data: never cached by the browser
    next();
  });
  staffApi.get('/feedback', requireRole(OFFICER, SUPERVISOR), sv.listCases, validate, staff.listCases);
  staffApi.get('/feedback/:referenceNo', requireRole(OFFICER, SUPERVISOR), v.referenceNo, validate, staff.getCase);
  staffApi.get('/feedback/:referenceNo/photo', requireRole(OFFICER, SUPERVISOR), v.referenceNo, validate, staff.getPhoto);
  staffApi.post('/feedback/:referenceNo/updates', requireRole(OFFICER), v.referenceNo, sv.updateCase, validate, staff.updateCase);
  staffApi.post('/feedback/:referenceNo/completion', requireRole(SUPERVISOR), v.referenceNo, sv.reportCompletion, validate, staff.reportCompletion);
  staffApi.get('/supervisors', requireRole(OFFICER), staff.listSupervisors);
  staffApi.post('/notices', requireRole(OFFICER), sv.publishNotice, validate, staff.publishNotice);
  api.use('/staff', staffApi);

  /* ---------- Administrator ---------- */
  const adminApi = express.Router();
  adminApi.use(requireRole(ADMIN), requireCsrf, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  adminApi.get('/staff', admin.listStaff);
  adminApi.post('/staff', sv.createStaff, validate, admin.createStaff);
  adminApi.patch('/staff/:staffId', sv.staffIdParam, sv.setActive, validate, admin.setActive);
  adminApi.get('/auth-events', sv.authEvents, validate, admin.listAuthEvents);
  adminApi.post('/demo-reset', admin.resetDemo);
  api.use('/admin', adminApi);

  return api;
}

module.exports = { createApiRouter };
