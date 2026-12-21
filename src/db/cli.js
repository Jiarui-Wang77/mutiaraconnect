/*
 * Database commands:
 *   npm run db:setup   create the tables, and load the demo data if the database is empty
 *   npm run db:reset   create the tables, then delete all data and load the demo data again
 */
const { pool } = require('../config/db');
const { migrate } = require('./migrate');
const { resetDemoData, seedIfEmpty } = require('./seed');

async function main() {
  const command = process.argv[2];
  if (!['setup', 'reset'].includes(command)) {
    console.log('Usage: node src/db/cli.js setup|reset');
    process.exitCode = 1;
    return;
  }
  await migrate();
  console.log('Tables are ready.');

  const accounts = command === 'reset' ? await resetDemoData() : await seedIfEmpty();
  if (accounts) {
    console.log('Demo data loaded. Staff accounts (all use DEMO_PASSWORD):');
    accounts.forEach((a) => console.log(`  ${a.role.padEnd(22)} ${a.email}`));
  } else {
    console.log('The database already has data, so the demo data was not loaded. Use "npm run db:reset" to start again.');
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
