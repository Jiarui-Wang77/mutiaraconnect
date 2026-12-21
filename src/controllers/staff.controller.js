/*
 * Staff API handlers: feedback cases (FR12, FR13), the supervisor's
 * completion report, and publishing notices (FR14).
 */
const { matchedData } = require('express-validator');
const feedbackService = require('../services/feedback.service');
const noticeModel = require('../models/notice.model');

async function listCases(req, res) {
  const { status, category, q } = matchedData(req, { locations: ['query'] });
  res.json(await feedbackService.listForStaff(req.user, { status, category, q }));
}

async function getCase(req, res) {
  res.json(await feedbackService.getForStaff(req.user, req.params.referenceNo));
}

async function getPhoto(req, res) {
  const photo = await feedbackService.getPhoto(req.user, req.params.referenceNo);
  res.set({
    'Content-Type': photo.mimeType,             // the type detected at upload, not the file name
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, no-store'
  });
  res.send(photo.data);
}

async function updateCase(req, res) {
  const { newStatus, replyText, assignedTo } = matchedData(req, { locations: ['body'] });
  res.json(await feedbackService.updateStatus(req.user, req.params.referenceNo, { newStatus, replyText, assignedTo }));
}

async function reportCompletion(req, res) {
  const { note } = matchedData(req, { locations: ['body'] });
  res.json(await feedbackService.reportCompletion(req.user, req.params.referenceNo, note));
}

async function listSupervisors(req, res) {
  res.json(await feedbackService.listSupervisors());
}

async function publishNotice(req, res) {
  const b = req.body; // every field below passed the publishNotice validator
  const base = { type: b.type, title: b.title, area: b.area, startDate: b.startDate, endDate: b.endDate };
  const data = b.type === 'RoadClosure'
    ? { ...base, roadName: b.roadName, closingHours: b.closingHours, detourRoute: b.detourRoute,
      isPedestrianRoute: b.isPedestrianRoute === true, latitude: b.latitude, longitude: b.longitude }
    : { ...base, details: b.details, contactInfo: b.contactInfo };
  res.status(201).json(await noticeModel.create(data, req.user.staffId));
}

module.exports = { listCases, getCase, getPhoto, updateCase, reportCompletion, listSupervisors, publishNotice };
