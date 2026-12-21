/*
 * Administrator API handlers: staff accounts, sign-in activity, demo reset.
 */
const { matchedData } = require('express-validator');
const adminService = require('../services/admin.service');

async function listStaff(req, res) {
  res.json({ staff: await adminService.listStaff(), demoResetEnabled: adminService.demoResetEnabled() });
}

async function createStaff(req, res) {
  const { name, email, role, workZone, password } = matchedData(req, { locations: ['body'] });
  res.status(201).json(await adminService.createStaff({ name, email, role, workZone, password }));
}

async function setActive(req, res) {
  const { isActive } = matchedData(req, { locations: ['body'] });
  res.json(await adminService.setActive(req.user, req.params.staffId, isActive));
}

async function listAuthEvents(req, res) {
  const { limit } = matchedData(req, { locations: ['query'] });
  res.json(await adminService.listAuthEvents(limit || 20));
}

async function resetDemo(req, res) {
  await adminService.resetDemo();
  res.status(204).end();
}

module.exports = { listStaff, createStaff, setActive, listAuthEvents, resetDemo };
