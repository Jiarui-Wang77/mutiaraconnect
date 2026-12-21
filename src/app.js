/*
 * Builds the Express application. The order of the middleware matters:
 *
 *   1. HTTPS redirect and security headers   every response
 *   2. /healthz                               for the hosting platform
 *   3. /api: JSON body, origin check, session, current user, routes
 *   4. Staff page guard                       before the static files
 *   5. Static front end (public/)
 *   6. 404 and error handlers
 */
const path = require('path');
const express = require('express');
const { pool } = require('./config/db');
const { sessionMiddleware } = require('./config/session');
const { enforceHttps, securityHeaders, checkOrigin } = require('./middleware/security');
const { loadUser } = require('./middleware/auth');
const { createPageGuard } = require('./middleware/pageGuard');
const { createLoginLimiter, createFeedbackLimiter } = require('./middleware/rateLimits');
const { apiNotFound, pageNotFound, errorHandler } = require('./middleware/errors');
const { createApiRouter } = require('./routes');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function createApp() {
  const app = express();

  // Railway (and most hosts) put a proxy in front of the app. Trusting one
  // proxy hop makes req.secure, req.ip and secure cookies work correctly.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(enforceHttps);
  app.use(securityHeaders);

  app.get('/healthz', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  app.use('/api',
    express.json({ limit: '20kb' }),
    checkOrigin,
    sessionMiddleware,
    loadUser,
    createApiRouter({ loginLimiter: createLoginLimiter(), feedbackLimiter: createFeedbackLimiter() }));
  app.use('/api', apiNotFound);

  app.use(createPageGuard(sessionMiddleware));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '1h' }));

  app.use(pageNotFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
