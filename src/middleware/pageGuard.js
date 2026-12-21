/*
 * Protects the staff HTML pages on the server (role-based route protection).
 *
 * Before express.static sends a staff page, this checks the session:
 *   not signed in       -> 302 redirect to the Staff login page
 *   wrong role          -> 403 page
 *   allowed             -> the page, with Cache-Control: no-store so the
 *                          browser's Back button cannot show it after sign-out
 * The page scripts and the API check again, so every layer is protected.
 */
const path = require('path');
const { STAFF_PAGES } = require('../domain/constants');
const { loadUser } = require('./auth');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

function createPageGuard(sessionMiddleware) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const page = req.path.replace(/\.html$/, '');
    const roles = STAFF_PAGES[page];
    if (!roles) return next();

    sessionMiddleware(req, res, (err) => {
      if (err) return next(err);
      Promise.resolve(loadUser(req, res, (err2) => {
        if (err2) return next(err2);
        res.set('Cache-Control', 'no-store');
        if (!req.user) {
          const target = req.originalUrl.replace(/^\//, '');
          return res.redirect(302, `/staff-login.html?next=${encodeURIComponent(target)}`);
        }
        if (!roles.includes(req.user.role)) {
          return res.status(403).sendFile(path.join(PUBLIC_DIR, '403.html'));
        }
        next();
      })).catch(next);
    });
  };
}

module.exports = { createPageGuard };
