/*
 * Authentication and role-based access control (RBAC).
 *
 * loadUser     on every API request: reads the staff id from the server-side
 *              session and loads that account from the database. If the
 *              account was deactivated, or the session is older than the
 *              absolute limit, the session is destroyed.
 * requireLogin 401 when nobody is signed in.
 * requireRole  403 when the signed-in role is not allowed. Checked on the
 *              server for every protected route; hiding a button in the
 *              browser is never treated as access control.
 */
const staffModel = require('../models/staff.model');
const { destroy } = require('../utils/sessionHelpers');
const { ABSOLUTE_MS, COOKIE_NAME, cookieOptions } = require('../config/session');

async function endSession(req, res) {
  await destroy(req);
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

async function loadUser(req, res, next) {
  const s = req.session;
  if (!s || !s.staffId) return next();

  // Absolute timeout: even an active session ends after SESSION_ABSOLUTE_HOURS
  if (!s.loginAt || Date.now() - s.loginAt > ABSOLUTE_MS) {
    await endSession(req, res);
    return next();
  }

  const user = await staffModel.findActiveById(s.staffId);
  if (!user) {
    await endSession(req, res);
    return next();
  }
  req.user = user;
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Sign in to continue.' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Sign in to continue.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Your account does not have access to this action.' });
    }
    next();
  };
}

module.exports = { loadUser, requireLogin, requireRole, endSession };
