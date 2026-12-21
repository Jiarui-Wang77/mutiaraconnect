/*
 * Staff account management for the Administrator role.
 */
const env = require('../config/env');
const staffModel = require('../models/staff.model');
const authEvents = require('../models/authEvent.model');
const { hashPassword } = require('./auth.service');
const { resetDemoData } = require('../db/seed');
const HttpError = require('../utils/httpError');
const { ROLES } = require('../domain/constants');

async function listStaff() {
  return staffModel.listAll();
}

async function createStaff(data) {
  if (await staffModel.existsByEmail(data.email)) {
    throw HttpError.badRequest({ email: 'A staff account with this email already exists.' });
  }
  return staffModel.create({
    name: data.name,
    email: data.email,
    role: data.role,
    workZone: data.role === ROLES.SUPERVISOR ? data.workZone : null,
    passwordHash: await hashPassword(data.password)
  });
}

// A deactivated account is signed out on its next request, because
// middleware/auth.js loads the user again and only accepts active accounts.
async function setActive(admin, staffId, isActive) {
  if (staffId === admin.staffId && !isActive) {
    throw HttpError.badRequest({ isActive: 'You cannot deactivate your own account.' });
  }
  const staff = await staffModel.findById(staffId);
  if (!staff) throw HttpError.notFound('No staff account matches this id.');
  return staffModel.setActive(staffId, isActive);
}

async function listAuthEvents(limit) {
  return authEvents.listRecent(limit);
}

function demoResetEnabled() {
  return env.allowDemoReset;
}

async function resetDemo() {
  if (!env.allowDemoReset) throw HttpError.notFound();
  await resetDemoData();
}

module.exports = { listStaff, createStaff, setActive, listAuthEvents, demoResetEnabled, resetDemo };
