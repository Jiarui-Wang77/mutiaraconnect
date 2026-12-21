/*
 * MySQL connection pool (mysql2).
 *
 * Every query in the models uses placeholders (?). Most use pool.execute(),
 * which sends the values separately from the SQL text as a prepared statement.
 * The two queries with LIMIT ? use pool.query(), where mysql2 escapes the value
 * itself, because MySQL 8 rejects a LIMIT value sent by execute(). Either way
 * user input cannot change the query (SQL injection defence).
 * multipleStatements stays off, so even a mistake cannot run a second,
 * injected statement.
 */
const mysql = require('mysql2/promise');
const env = require('./env');

const options = {
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 0,               // close every idle connection after idleTimeout, so an idle app sends
  idleTimeout: 60000,       // nothing to the database and Railway's serverless mode can let both sleep
  enableKeepAlive: true,
  multipleStatements: false,
  charset: 'utf8mb4',
  timezone: 'Z',          // read and write DATETIME values as UTC
  decimalNumbers: true,   // latitude and longitude come back as numbers
  allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval  // see env.js (MySQL 8 sign-in)
};

const pool = env.db.url
  ? mysql.createPool({ uri: env.db.url, ...options })
  : mysql.createPool({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    ...options
  });

// Keep every connection on UTC so NOW() and the stored values agree.
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

/**
 * Runs fn(connection) inside a transaction. Commits if fn succeeds,
 * rolls back if it throws, and always releases the connection.
 */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };
