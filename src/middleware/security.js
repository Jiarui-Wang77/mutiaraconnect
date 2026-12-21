/*
 * HTTP-level security:
 *   enforceHttps     redirects http:// to https:// in production (the host
 *                    ends TLS and passes X-Forwarded-Proto)
 *   securityHeaders  helmet: Content Security Policy (XSS defence), HSTS,
 *                    no MIME sniffing, no framing (clickjacking), referrer policy
 *   checkOrigin      rejects data-changing API requests sent from another website
 */
const helmet = require('helmet');
const env = require('../config/env');

function enforceHttps(req, res, next) {
  if (!env.isProduction || req.secure || req.path === '/healthz') return next();
  const base = env.appOrigin || `https://${req.host}`;
  res.redirect(301, base + req.originalUrl);
}

// Map tiles may come from OpenStreetMap or Esri, so both are allowed as images.
const MAP_TILE_HOSTS = [
  'https://tile.openstreetmap.org',
  'https://*.tile.openstreetmap.org',
  'https://server.arcgisonline.com',
  'https://services.arcgisonline.com'
];

const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],             // no inline or third-party scripts
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', ...MAP_TILE_HOSTS], // blob: for the photo preview
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: env.isProduction ? [] : null
    }
  },
  // HSTS: browsers use HTTPS for this site for one year
  strictTransportSecurity: env.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  frameguard: { action: 'deny' },        // older browsers: never show this site inside a frame
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
});

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function checkOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('Origin');
  if (!origin) return next(); // not sent by every client; staff routes also need the CSRF token
  const allowed = [`${req.protocol}://${req.host}`];
  if (env.appOrigin) allowed.push(env.appOrigin);
  if (!allowed.includes(origin)) {
    return res.status(403).json({ message: 'Requests from other websites are not allowed.' });
  }
  next();
}

module.exports = { enforceHttps, securityHeaders, checkOrigin };
