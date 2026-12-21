/*
 * Feedback workflow (business rules).
 * - Submitting creates the case, its first status update and the photo in one transaction.
 * - Status changes follow the state diagram (constants.TRANSITIONS).
 * - Who may see what (RBAC at record level):
 *     Communication Officer: every case, with contact details
 *     Site Supervisor:       only cases assigned to them, without contact details
 *     Administrator:         no access to cases (manages accounts only)
 */
const { withTransaction } = require('../config/db');
const feedbackModel = require('../models/feedback.model');
const staffModel = require('../models/staff.model');
const HttpError = require('../utils/httpError');
const { ROLES, TRANSITIONS } = require('../domain/constants');
const { currentYear } = require('../utils/time');

const CONTACT_FIELDS = ['contactName', 'contactPhone', 'contactEmail'];

/* ---------------- Public ---------------- */

async function submit(fields, photo) {
  const now = new Date();
  return withTransaction(async (conn) => {
    const referenceNo = await feedbackModel.nextReferenceNo(conn, currentYear(now));
    await feedbackModel.insertCase(conn, { ...fields, referenceNo, submittedAt: now });
    if (photo) await feedbackModel.insertPhoto(conn, referenceNo, photo);
    return { referenceNo, status: 'Submitted', submittedAt: now };
  });
}

async function trackPublic(referenceNo) {
  const result = await feedbackModel.findPublicStatus(referenceNo);
  if (!result) throw HttpError.notFound('No feedback matches this reference number.');
  return result;
}

/* ---------------- Staff: who may see a case ---------------- */

function canView(user, c) {
  if (user.role === ROLES.OFFICER) return true;
  if (user.role === ROLES.SUPERVISOR) return c.assignedToId === user.staffId;
  return false;
}

// Supervisors do not need residents' contact details to fix site problems,
// so the API leaves them out (data minimisation, PDPA 2010).
function shapeForRole(user, c) {
  const out = { ...c, photo: c.hasPhoto ? `/api/staff/feedback/${encodeURIComponent(c.referenceNo)}/photo` : null };
  if (user.role !== ROLES.OFFICER) {
    CONTACT_FIELDS.forEach((f) => delete out[f]);
    out.contactsHidden = true;
  }
  return out;
}

async function listForStaff(user, filters) {
  const query = { ...filters };
  if (user.role === ROLES.SUPERVISOR) query.assignedTo = user.staffId;
  const cases = await feedbackModel.listSummaries(query);
  return cases.map((c) => {
    const shaped = shapeForRole(user, c);
    delete shaped.description;
    return shaped;
  });
}

async function getForStaff(user, referenceNo) {
  const c = await feedbackModel.findCase(referenceNo);
  if (!c) throw HttpError.notFound('No feedback case matches this reference number.');
  if (!canView(user, c)) throw HttpError.forbidden('This case is not assigned to you.');
  const updates = await feedbackModel.listUpdates(referenceNo);
  return { ...shapeForRole(user, c), updates };
}

async function getPhoto(user, referenceNo) {
  const c = await feedbackModel.findCase(referenceNo);
  if (!c || !c.hasPhoto) throw HttpError.notFound('No photo is attached to this case.');
  if (!canView(user, c)) throw HttpError.forbidden('This case is not assigned to you.');
  return feedbackModel.findPhoto(referenceNo);
}

/* ---------------- Officer: update the status (FR13) ---------------- */

const blank = (v) => v === undefined || v === null || String(v).trim() === '';

async function checkTransition(c, payload) {
  const allowed = TRANSITIONS[c.status] || [];
  if (!allowed.length) return { newStatus: 'This case is resolved and can no longer be changed.' };
  if (!allowed.includes(payload.newStatus)) return { newStatus: 'Choose what to do with this case.' };

  const errors = {};
  const replyOnly = payload.newStatus === c.status;
  let supervisor = null;

  if (payload.newStatus === 'Assigned') {
    supervisor = blank(payload.assignedTo) ? null : await staffModel.findActiveById(Number(payload.assignedTo));
    if (!supervisor || supervisor.role !== ROLES.SUPERVISOR) {
      errors.assignedTo = 'Choose the site supervisor responsible for this case.';
    }
  }
  if ((replyOnly || payload.newStatus === 'Resolved') && blank(payload.replyText)) {
    errors.replyText = replyOnly
      ? 'Write the reply to send to the public.'
      : 'Write a resolution reply that tells the public what was fixed.';
  }
  if (payload.newStatus === 'Resolved' && !c.workCompletedAt) {
    errors.newStatus = 'The site supervisor has not reported the work as complete yet.';
  }
  return Object.keys(errors).length ? errors : { ok: true, supervisor };
}

async function updateStatus(user, referenceNo, payload) {
  await withTransaction(async (conn) => {
    // Lock the row so two officers cannot change the same case at once
    const c = await feedbackModel.findCase(referenceNo, { conn, forUpdate: true });
    if (!c) throw HttpError.notFound('No feedback case matches this reference number.');

    const check = await checkTransition(c, payload);
    if (!check.ok) throw HttpError.badRequest(check);

    const reply = blank(payload.replyText) ? null : String(payload.replyText).trim();
    const supervisorId = check.supervisor ? check.supervisor.staffId : null;
    await feedbackModel.insertStatusUpdate(conn, {
      referenceNo, newStatus: payload.newStatus, replyText: reply,
      assignedTo: supervisorId, updatedAt: new Date(), recordedBy: user.staffId
    });
    await feedbackModel.setStatus(conn, referenceNo, payload.newStatus, supervisorId || undefined);
  });
  return getForStaff(user, referenceNo);
}

/* ---------------- Supervisor: report the site work as complete ---------------- */

async function reportCompletion(user, referenceNo, note) {
  await withTransaction(async (conn) => {
    const c = await feedbackModel.findCase(referenceNo, { conn, forUpdate: true });
    if (!c) throw HttpError.notFound('No feedback case matches this reference number.');
    if (c.assignedToId !== user.staffId) throw HttpError.forbidden('This case is not assigned to you.');
    if (c.status !== 'Assigned') throw HttpError.badRequest({ note: 'Only cases with the status Assigned can be reported as complete.' });
    if (c.workCompletedAt) throw HttpError.badRequest({ note: 'You have already reported this work as complete.' });
    await feedbackModel.setWorkCompleted(conn, referenceNo, new Date(), note);
  });
  return getForStaff(user, referenceNo);
}

async function listSupervisors() {
  const list = await staffModel.listActiveSupervisors();
  return list.map((s) => ({ staffId: s.staffId, name: s.name, workZone: s.workZone }));
}

module.exports = {
  submit, trackPublic, listForStaff, getForStaff, getPhoto, updateStatus, reportCompletion, listSupervisors
};
