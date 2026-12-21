/*
 * Creates the tables in schema.sql if they do not exist yet.
 * Runs at every start-up; it never changes or deletes existing data.
 */
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

function statements() {
  const sql = fs.readFileSync(SCHEMA_FILE, 'utf8')
    .split('\n')
    .map((line) => line.replace(/--.*$/, ''))   // drop comments (they may contain ";")
    .join('\n');
  return sql.split(';').map((s) => s.trim()).filter(Boolean);
}

async function migrate() {
  for (const statement of statements()) {
    await pool.query(statement);   // trusted SQL from our own file, one statement at a time
  }
}

module.exports = { migrate };
