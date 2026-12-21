/*
 * Entry point: prepares the database, then starts the web server.
 *   npm start      production
 *   npm run dev    restarts when a file changes
 */
const env = require('./config/env');
const { pool } = require('./config/db');
const { store } = require('./config/session');
const { migrate } = require('./db/migrate');
const { seedIfEmpty } = require('./db/seed');
const { createApp } = require('./app');

async function start() {
  await migrate();
  if (env.seedOnStart) {
    const accounts = await seedIfEmpty();
    if (accounts) console.log(`Demo data loaded (${accounts.length} staff accounts).`);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`MutiaraConnect is running on port ${env.port} (${env.isProduction ? 'production' : 'development'}).`);
  });

  // Finish open requests and close the database cleanly when the host stops the app
  const shutdown = () => {
    server.close(async () => {
      await store.close().catch(() => {});
      await pool.end().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('The server could not start:', err.message);
  process.exit(1);
});
