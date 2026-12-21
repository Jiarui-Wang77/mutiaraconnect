/*
 * Server-side sessions (session tracking).
 *
 * The browser only holds a random session ID in a cookie. Who is signed in,
 * their role, the CSRF token and the sign-in time stay on the server, in the
 * MySQL "sessions" table, so they survive a server restart and cannot be
 * edited by the user.
 *
 * Cookie flags:
 *   HttpOnly  JavaScript cannot read the cookie, so an XSS bug cannot steal it
 *   Secure    sent over HTTPS only (production)
 *   SameSite  Lax: not sent with cross-site form posts (CSRF defence)
 *   Max-Age   idle timeout; "rolling" restarts it on every request
 */
const session = require('express-session');
const createMySQLStore = require('express-mysql-session');
const env = require('./env');
const { pool } = require('./db');

const MySQLStore = createMySQLStore(session);
const COOKIE_NAME = 'mc.sid';
const IDLE_MS = env.session.idleMinutes * 60 * 1000;
const ABSOLUTE_MS = env.session.absoluteHours * 60 * 60 * 1000;

const cookieOptions = {
  path: '/',
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax'
};

const store = new MySQLStore({
  createDatabaseTable: true,
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000, // delete expired sessions every 15 minutes
  expiration: IDLE_MS
}, pool);

const sessionMiddleware = session({
  name: COOKIE_NAME,          // not the default "connect.sid", so the stack is not advertised
  secret: env.session.secret, // signs the cookie so a changed ID is rejected
  store,
  resave: false,
  saveUninitialized: false,   // no cookie until someone signs in
  rolling: true,              // every request restarts the idle timer
  cookie: { ...cookieOptions, maxAge: IDLE_MS }
});

module.exports = { sessionMiddleware, store, COOKIE_NAME, cookieOptions, IDLE_MS, ABSOLUTE_MS };
