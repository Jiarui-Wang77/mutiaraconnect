/*
 * CSRF protection: synchronizer token pattern (OWASP).
 *
 * After sign-in the server keeps a random token in the session and gives
 * it to the page (login and /api/auth/me responses). Every request that
 * changes data must send it back in the X-CSRF-Token header. Another
 * website can make the browser send the session cookie, but it cannot read
 * the token, so its forged request is rejected with 403.
 */
const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function issueCsrfToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function tokensMatch(sent, expected) {
  if (typeof sent !== 'string' || typeof expected !== 'string' || sent.length !== expected.length) return false;
  // Constant-time comparison: the time taken does not reveal how many characters matched
  return crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
}

function requireCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const expected = req.session && req.session.csrfToken;
  if (!tokensMatch(req.get('X-CSRF-Token'), expected)) {
    return res.status(403).json({ message: 'The security check failed. Refresh the page and try again.', code: 'CSRF' });
  }
  next();
}

module.exports = { issueCsrfToken, requireCsrf };
