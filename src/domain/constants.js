/*
 * Values shared by the whole server. They match the enumerations in the
 * class diagram and the constants in public/js/app.js, so the browser and
 * the server always agree on what is valid.
 */

// «enumeration» CaseStatus, in workflow order (state diagram)
const STATUSES = ['Submitted', 'UnderReview', 'Assigned', 'Resolved'];

// «enumeration» FeedbackCategory
const CATEGORIES = ['BusinessAccess', 'NoiseAndDust', 'PedestrianAccess', 'RoadAndTraffic', 'Others'];

// Work zones along the line, north to south
const ZONES = ['Komtar', 'Jelutong', 'Gelugor', 'Bayan Baru', 'Bayan Lepas'];
const NOTICE_AREAS = ZONES.concat(['All zones']);
const NOTICE_TYPES = ['Announcement', 'RoadClosure'];

// Allowed status changes (state diagram). The same status again means
// "add a reply without changing the status".
const TRANSITIONS = {
  Submitted: ['UnderReview'],
  UnderReview: ['Assigned', 'UnderReview'],
  Assigned: ['Resolved'],
  Resolved: []
};

// Role-based access control (RBAC): the three staff roles
const ROLES = {
  ADMIN: 'Admin',
  OFFICER: 'CommunicationOfficer',
  SUPERVISOR: 'SiteSupervisor'
};
const ROLE_LABELS = {
  Admin: 'Administrator',
  CommunicationOfficer: 'Communication Officer',
  SiteSupervisor: 'Site Supervisor'
};

// Which staff pages each role may open. The server checks this before it
// sends the page (see middleware/pageGuard.js); the API checks each action.
const STAFF_PAGES = {
  '/staff-dashboard': [ROLES.OFFICER, ROLES.SUPERVISOR],
  '/staff-case': [ROLES.OFFICER, ROLES.SUPERVISOR],
  '/staff-update': [ROLES.OFFICER],
  '/staff-publish': [ROLES.OFFICER],
  '/staff-admin': [ROLES.ADMIN]
};

const REFERENCE_PATTERN = /^MC-\d{4}-\d{4}$/;

module.exports = {
  STATUSES, CATEGORIES, ZONES, NOTICE_AREAS, NOTICE_TYPES, TRANSITIONS,
  ROLES, ROLE_LABELS, STAFF_PAGES, REFERENCE_PATTERN
};
