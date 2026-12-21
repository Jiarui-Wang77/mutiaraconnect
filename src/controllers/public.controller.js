/*
 * Public API handlers (no sign-in needed): notices, closures, schedule,
 * feedback submission and tracking. Only fields that passed validation
 * (matchedData) are used, so extra fields in a request are ignored.
 */
const { matchedData } = require('express-validator');
const noticeModel = require('../models/notice.model');
const scheduleModel = require('../models/schedule.model');
const feedbackService = require('../services/feedback.service');
const HttpError = require('../utils/httpError');
const { todayYMD } = require('../utils/time');

async function listNotices(req, res) {
  const { type, limit } = matchedData(req, { locations: ['query'] });
  res.json(await noticeModel.list({ type, limit }));
}

async function getNotice(req, res) {
  const notice = await noticeModel.findById(req.params.noticeId);
  if (!notice) throw HttpError.notFound('This notice does not exist or has been removed.');
  res.json(notice);
}

async function listClosures(req, res) {
  const { when } = matchedData(req, { locations: ['query'] });
  res.json(await noticeModel.listClosures({ when: when || 'all', today: todayYMD() }));
}

async function listSchedule(req, res) {
  const { zone, from, to } = matchedData(req, { locations: ['query'] });
  res.json(await scheduleModel.list({ zone, from, to }));
}

async function submitFeedback(req, res) {
  const f = matchedData(req, { locations: ['body'] });
  const result = await feedbackService.submit({
    category: f.category,
    location: f.location,
    description: f.description,
    contactName: f.contactName,
    contactPhone: f.contactPhone,
    contactEmail: f.contactEmail
  }, req.photo || null);
  res.status(201).json(result);
}

async function trackFeedback(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json(await feedbackService.trackPublic(req.params.referenceNo));
}

module.exports = { listNotices, getNotice, listClosures, listSchedule, submitFeedback, trackFeedback };
