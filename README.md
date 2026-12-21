# MutiaraConnect, Part B full stack (CMT322)

A community information and feedback platform for the Penang LRT Mutiara Line construction.
Part B connects the Part A pages to a Node.js / Express REST API and a MySQL database, with sign-in, three staff roles, and the security controls listed below.

**Live site:** https://mutiaraconnect-production.up.railway.app

| Layer | Technology |
| --- | --- |
| Front end | HTML, CSS and JavaScript from Part A (`public/`), Leaflet map |
| Back end | Node.js 22, Express 5, REST API with JSON |
| Database | MySQL 8 (Railway); all tests also pass on MariaDB 10.11 |
| Sessions | express-session with the session data stored in MySQL |
| Hosting | Railway (web service and MySQL in one project), HTTPS on the Railway domain |

## 1. Run it on your computer / 本地运行

You need Node.js 22 and MySQL 8 (XAMPP's MariaDB also works).

1. Create a database and a user in MySQL:
   ```sql
   CREATE DATABASE mutiaraconnect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'mc'@'localhost' IDENTIFIED BY 'choose-a-password';
   GRANT ALL ON mutiaraconnect.* TO 'mc'@'localhost';
   ```
2. Copy `.env.example` to `.env`, then fill in `DB_PASSWORD` and `SESSION_SECRET`.
3. Install and prepare the database:
   ```bash
   npm install
   npm run db:setup     # creates the tables and loads the demo data
   npm run dev          # http://localhost:3000
   ```
4. To start the demo data again (the next feedback becomes MC-2026-0153 again), run `npm run db:reset`.
   The administrator can also do this from the **Staff accounts** page when `ALLOW_DEMO_RESET=true`.

## 2. Demo accounts / 演示账号

Every demo account uses the password in `DEMO_PASSWORD` (locally the default is `Mutiara@2026`).

| Role | Email | What the role can do |
| --- | --- | --- |
| Communication Officer | `officer@mutiaraconnect.my` | Every case with contact details, update status, assign a supervisor, reply, publish notices |
| Site Supervisor (Komtar) | `supervisor@mutiaraconnect.my` | Only cases assigned to them, no contact details, report the site work as complete |
| Administrator | `admin@mutiaraconnect.my` | Staff accounts and sign-in activity only, no access to feedback cases |

Other seeded accounts: `daniel.ong@` (officer), and supervisors for Jelutong, Gelugor, Bayan Baru and Bayan Lepas (see the Staff accounts page).

## 3. Tests / 测试

```bash
npm test
```

43 automated tests run against a separate database, `mutiaraconnect_test` (create it like the main database, or set `DB_TEST_NAME`).
They cover the functional requirements, sessions, every role, CSRF, SQL injection, file checks, rate limiting and the security headers.
The test names are written as sentences, so the output can go straight into the report's testing section.

## 4. Deploy to Railway / 部署到 Railway

1. Push this folder to a GitHub repository. `.env` and `node_modules/` are in `.gitignore`, so they are not uploaded.
2. On Railway, create a project and choose **Deploy from GitHub repo**. Pick the repository.
3. In the same project, add a **MySQL** database.
4. Open the web service, then **Variables**, and add:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `${{MySQL.MYSQL_URL}}` (a reference to the database service) |
   | `NODE_ENV` | `production` |
   | `SESSION_SECRET` | a random string of 64 characters (see `.env.example`) |
   | `DEMO_PASSWORD` | the password for the demo accounts |
   | `SEED_DEMO_DATA` | `true` |
   | `ALLOW_DEMO_RESET` | `true` before the demo, `false` afterwards |
   | `SESSION_IDLE_MINUTES` | `30` normally, `2` to show the idle timeout during the demo |

5. Open **Settings > Networking** and click **Generate Domain**. The site is now at `https://<name>.up.railway.app`, with a valid TLS certificate.
6. Add `APP_ORIGIN=https://<name>.up.railway.app` to the variables.
7. In **Settings > Deploy**, set the healthcheck path to `/healthz`.

Railway runs `npm start`. On start-up the server creates any missing tables and, when `SEED_DEMO_DATA=true`, loads the demo data into an empty database.

On Railway's Free plan every service runs in serverless mode: the app and the database sleep after about 10 minutes without traffic and wake on the next request, so the first request after a break is slow. Open the site a minute before a demo.
Open the site a few minutes before the demonstration to wake it up.

## 5. Security controls / 安全措施

| Control | What it does | Where |
| --- | --- | --- |
| Password hashing | bcrypt, cost 12, a new salt per password. The hash never leaves the server. | `src/services/auth.service.js` |
| Parameterised queries | Every query uses `?` placeholders through mysql2, and multiple statements are off (SQL injection). | `src/models/*.js`, `src/config/db.js` |
| Server-side validation | express-validator checks every field, type, length and allowed value. Controllers use only the fields they expect. | `src/validators/`, `src/middleware/validate.js` |
| XSS protection | Content Security Policy allows scripts from this site only, and the pages escape every value with `MC.esc()` or `textContent`. | `src/middleware/security.js`, `public/js/app.js` |
| CSRF protection | A random token is kept in the session. Data-changing staff requests must send it in `X-CSRF-Token`. The server also checks the `Origin` header, and the cookie is SameSite=Lax. | `src/middleware/csrf.js`, `src/middleware/security.js` |
| HTTPS | Railway provides TLS. In production, http:// redirects to https://, HSTS is sent, and the cookie is `Secure`. | `src/middleware/security.js` |
| Rate limiting | 5 failed sign-ins per 15 minutes, and 10 feedback submissions per hour, per IP address. | `src/middleware/rateLimits.js` |
| Safe photo upload | One file of up to 5 MB. The type is checked from the file's first bytes and stored in MySQL, never on disk. | `src/middleware/upload.js` |
| Least privilege and PDPA | Supervisors never receive contact details, and the administrator cannot open cases. | `src/services/feedback.service.js` |
| Error handling | Users see a short message. Stack traces and SQL errors stay in the server log. | `src/middleware/errors.js` |
| Dependency check | `npm audit` reports 0 known vulnerabilities. An `overrides` entry makes express-mysql-session use the same patched mysql2 as the app. | `package.json` |

## 6. Session management / 会话管理

- **Server-side sessions.** The browser holds only a random, signed session ID in the `mc.sid` cookie. The staff id, role, CSRF token and sign-in time are stored in the MySQL `sessions` table.
- **Cookie flags.** `HttpOnly` (no JavaScript access), `Secure` (HTTPS only, production), and `SameSite=Lax`.
- **Sign-in.** The password is checked with bcrypt. The session ID is replaced with `req.session.regenerate()` to prevent session fixation. Every attempt is written to `auth_event`.
- **Sign-out.** The session row is deleted, the cookie is cleared, and the event is logged.
- **Timeouts.**
  - Idle timeout: `SESSION_IDLE_MINUTES`. Every request restarts the timer (`rolling`).
  - Absolute limit: `SESSION_ABSOLUTE_HOURS`.
  - When a session ends, the page goes to Staff login and explains why.
- **Account checks on every request.** The account is loaded again on each request, so a deactivated account or a changed role takes effect immediately.
- **Protected pages.**
  - The server checks the role before it sends a staff page: 302 to login when signed out, 403 for the wrong role.
  - Staff pages and staff API responses use `Cache-Control: no-store`, so the Back button does not show them after sign-out.

## 7. Project structure / 文件结构

```
public/                  front end (Part A pages, now calling the API)
  staff-admin.html       new: staff accounts and sign-in activity (Administrator)
  403.html, 404.html     error pages
src/
  server.js              start-up: create tables, load demo data, listen
  app.js                 middleware order
  config/                env.js (settings), db.js (MySQL pool), session.js
  domain/constants.js    statuses, categories, zones, workflow, roles, page access
  routes/index.js        every API route with its guards
  controllers/           request and response handling
  services/              business rules: workflow, record-level access, accounts
  models/                SQL queries (all parameterised)
  validators/            express-validator rules
  middleware/            auth (RBAC), csrf, security headers, rate limits, upload, page guard, errors
  db/schema.sql          all tables (source for the ERD)
  db/seed.js             demo data, relative to today
test/api.test.js         automated tests
```

## 8. Credits / 引用

- Express, express-session, express-mysql-session, mysql2, bcryptjs, helmet, express-rate-limit, express-validator, multer, dotenv. Testing: supertest and the Node.js test runner.
- Leaflet (BSD-2-Clause). Map data © OpenStreetMap contributors.
- Fonts: Atkinson Hyperlegible and Barlow Semi Condensed (SIL Open Font License).
- All names, phone numbers, cases and notices are fictional sample data.
