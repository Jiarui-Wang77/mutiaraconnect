/*
 * Reads every setting from environment variables, so no password or secret
 * is written in the code or committed to Git. Locally they come from a .env
 * file (see .env.example); on Railway they are set in the service's Variables.
 */
require('dotenv').config({ quiet: true });

const isProduction = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function number(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// The session secret signs the session cookie. A weak or missing secret in
// production would let anyone forge a cookie, so the server refuses to start.
function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (isProduction) {
    throw new Error('SESSION_SECRET must be set to a random string of at least 32 characters in production.');
  }
  return 'local-development-secret-do-not-use-in-production';
}

function flag(name, fallback) {
  const v = process.env[name];
  if (v === 'true') return true;
  if (v === 'false') return false;
  return fallback;
}

/** True when the database is on Railway's private network or on this computer. */
function isPrivateDbHost() {
  let host = process.env.DB_HOST || process.env.MYSQLHOST || 'localhost';
  const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
  if (url) {
    try { host = new URL(url).hostname; } catch { host = ''; }
  }
  host = host.replace(/^\[|\]$/g, '').toLowerCase();
  return /\.railway\.internal$/.test(host) || ['localhost', '127.0.0.1', '::1'].includes(host);
}

module.exports = {
  isProduction,
  isTest,
  port: number('PORT', 3000),

  // Malaysia time, used for "today" in closures and the construction schedule
  timeZone: process.env.APP_TIMEZONE || 'Asia/Kuala_Lumpur',

  // Public address of the site, e.g. https://mutiaraconnect.up.railway.app
  // Used for the HTTPS redirect and the cross-site request check.
  appOrigin: (process.env.APP_ORIGIN || '').replace(/\/+$/, '') || null,

  db: {
    // Railway: set DATABASE_URL to ${{MySQL.MYSQL_URL}}
    url: process.env.DATABASE_URL || process.env.MYSQL_URL || null,
    host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    port: number('DB_PORT', number('MYSQLPORT', 3306)),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'mutiaraconnect',
    // MySQL 8 signs in with caching_sha2_password. Without TLS, the first sign-in
    // after a database restart needs the server's RSA public key. Fetching it is
    // allowed only where the network itself is private: Railway's private network
    // (*.railway.internal, encrypted between services) and this computer.
    // DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true or false overrides this.
    allowPublicKeyRetrieval: flag('DB_ALLOW_PUBLIC_KEY_RETRIEVAL', isPrivateDbHost())
  },

  session: {
    secret: sessionSecret(),
    idleMinutes: number('SESSION_IDLE_MINUTES', 30),   // signed out after this much inactivity
    absoluteHours: number('SESSION_ABSOLUTE_HOURS', 8)  // signed out after this long, even if active
  },

  bcryptRounds: number('BCRYPT_ROUNDS', 12),

  // Demo data
  seedOnStart: process.env.SEED_DEMO_DATA === 'true',     // fill an empty database on start-up
  allowDemoReset: process.env.ALLOW_DEMO_RESET === 'true', // show "Reset demo data" to the admin
  demoPassword: process.env.DEMO_PASSWORD || (isProduction ? null : 'Mutiara@2026')
};
