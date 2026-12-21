/*
 * Checks a staff email and password.
 * Passwords are stored as bcrypt hashes (salted, deliberately slow), so a
 * leaked database does not reveal them.
 */
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const staffModel = require('../models/staff.model');
const authEvents = require('../models/authEvent.model');
const HttpError = require('../utils/httpError');

// Compared against when the email does not exist, so a wrong email takes as
// long as a wrong password and the response time does not reveal valid emails.
let dummyHash = null;
function getDummyHash() {
  if (!dummyHash) dummyHash = bcrypt.hashSync('not-a-real-password', env.bcryptRounds);
  return dummyHash;
}

async function login(email, password, meta) {
  const user = await staffModel.findForLogin(email);
  const matches = await bcrypt.compare(password, user ? user.passwordHash : getDummyHash());

  if (!user || !matches || !user.isActive) {
    await authEvents.record('LOGIN_FAILED', { staffId: user ? user.staffId : null, email, ...meta });
    // Same message for every case, so it never confirms which part was wrong
    throw new HttpError(401, 'The email or password is incorrect.');
  }

  await staffModel.recordLogin(user.staffId);
  await authEvents.record('LOGIN_SUCCESS', { staffId: user.staffId, email, ...meta });
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

async function hashPassword(password) {
  return bcrypt.hash(password, env.bcryptRounds);
}

module.exports = { login, hashPassword };
