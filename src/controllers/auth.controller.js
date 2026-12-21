/*
 * Sign-in, sign-out and "who am I" (FR11, session management).
 */
const { matchedData } = require('express-validator');
const env = require('../config/env');
const authService = require('../services/auth.service');
const authEvents = require('../models/authEvent.model');
const { issueCsrfToken } = require('../middleware/csrf');
const { endSession } = require('../middleware/auth');
const { regenerate, save } = require('../utils/sessionHelpers');

const requestMeta = (req) => ({ ip: req.ip, userAgent: req.get('User-Agent') });

// What the browser receives about the signed-in user. Never the hash.
const sessionView = (user, csrfToken) => ({
  staffId: user.staffId,
  name: user.name,
  email: user.email,
  role: user.role,
  roleLabel: user.roleLabel,
  workZone: user.workZone,
  csrfToken,
  idleTimeoutMinutes: env.session.idleMinutes
});

async function login(req, res) {
  const { email, password } = matchedData(req, { locations: ['body'] });
  const user = await authService.login(email, password, requestMeta(req));

  // New session ID after sign-in, so an ID planted before sign-in is useless (session fixation)
  await regenerate(req);
  req.session.staffId = user.staffId;
  req.session.role = user.role;
  req.session.loginAt = Date.now();
  const csrfToken = issueCsrfToken(req);
  await save(req);

  res.json(sessionView(user, csrfToken));
}

async function logout(req, res) {
  await authEvents.record('LOGOUT', { staffId: req.user.staffId, email: req.user.email, ...requestMeta(req) });
  await endSession(req, res); // deletes the session row and clears the cookie
  res.status(204).end();
}

async function me(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json(sessionView(req.user, issueCsrfToken(req)));
}

module.exports = { login, logout, me };
