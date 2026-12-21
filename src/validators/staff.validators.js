/*
 * Validation for sign-in, staff and administrator requests.
 */
const { body, query, param } = require('express-validator');
const { requiredText, optionalText, isDate } = require('./helpers');
const { STATUSES, CATEGORIES, ZONES, NOTICE_AREAS, NOTICE_TYPES, ROLES } = require('../domain/constants');

const login = [
  requiredText('email', 'Enter your staff email address.')
    .isEmail().withMessage('Enter an email address like name@mutiaraconnect.my.').bail()
    .isLength({ max: 150 }).withMessage('Enter a valid staff email address.')
    .customSanitizer((v) => v.toLowerCase()),
  body('password')
    .custom((v) => typeof v === 'string' && v.length > 0).withMessage('Enter your password.').bail()
    .isLength({ max: 200 }).withMessage('Enter your password.')
];

const listCases = [
  query('status').optional({ values: 'falsy' }).isIn(STATUSES).withMessage('Unknown status.'),
  query('category').optional({ values: 'falsy' }).isIn(CATEGORIES).withMessage('Unknown category.'),
  query('q').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }).withMessage('Use a shorter search.')
];

// The workflow rules (which status may follow which) are checked in the service.
const updateCase = [
  requiredText('newStatus', 'Choose what to do with this case.')
    .isIn(STATUSES).withMessage('Choose what to do with this case.'),
  optionalText('replyText').isLength({ max: 1000 }).withMessage('Keep the reply under 1,000 characters.'),
  body('assignedTo').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Choose the site supervisor responsible for this case.').toInt()
];

const reportCompletion = [
  requiredText('note', 'Describe the work that was done on site.')
    .isLength({ min: 10 }).withMessage('Describe the work in at least 10 characters.').bail()
    .isLength({ max: 500 }).withMessage('Keep the note under 500 characters.')
];

const inPenang = (lat, lng) => lat >= 5.1 && lat <= 5.6 && lng >= 100.1 && lng <= 100.6;

// FR14. Fields for the other notice type are ignored (only checked fields are saved).
// Conditions: the fields of one notice type are checked only for that type
const closureOnly = (value, { req }) => req.body.type === 'RoadClosure';
const announcementOnly = (value, { req }) => req.body.type === 'Announcement';
const isClosure = { when: closureOnly };
const isAnnouncement = { when: announcementOnly };

const publishNotice = [
  requiredText('type', 'Choose the type of notice.').isIn(NOTICE_TYPES).withMessage('Choose the type of notice.'),
  requiredText('title', 'Enter a title for the notice.').isLength({ max: 120 }).withMessage('Keep the title under 120 characters.'),
  requiredText('area', 'Choose the affected area.').custom((v, { req }) =>
    (req.body.type === 'RoadClosure' ? ZONES : NOTICE_AREAS).includes(v)).withMessage('Choose the affected area.'),
  requiredText('startDate', 'Enter the start date.').custom(isDate).withMessage('Enter the start date.'),
  requiredText('endDate', 'Enter the end date.').custom(isDate).withMessage('Enter the end date.').bail()
    .custom((v, { req }) => !isDate(req.body.startDate) || v >= req.body.startDate)
    .withMessage('The end date must be on or after the start date.'),

  // Road closure fields
  requiredText('roadName', 'Enter the road or walkway that is closed.', isClosure)
    .isLength({ max: 150 }).withMessage('Keep the road name under 150 characters.'),
  requiredText('closingHours', 'Enter the closing hours, for example 11:00 pm to 5:00 am.', isClosure)
    .isLength({ max: 100 }).withMessage('Keep the closing hours under 100 characters.'),
  requiredText('detourRoute', 'Describe the detour or diverted route.', isClosure)
    .isLength({ min: 20 }).withMessage('Describe the detour in at least 20 characters.').bail()
    .isLength({ max: 2000 }).withMessage('Keep the detour under 2,000 characters.'),
  body('isPedestrianRoute').if(closureOnly)
    .optional().isBoolean().withMessage('Choose who the closure affects.').toBoolean(),
  body('latitude').if(closureOnly)
    .custom((v, { req }) => inPenang(Number(v), Number(req.body.longitude)) && String(v).trim() !== '' && String(req.body.longitude).trim() !== '')
    .withMessage('Click the map to place the closure, or enter coordinates within Penang.').toFloat(),
  body('longitude').if(closureOnly).toFloat(),

  // Announcement fields
  requiredText('details', 'Write the details of the announcement.', isAnnouncement)
    .isLength({ min: 20 }).withMessage('Write at least 20 characters of detail.').bail()
    .isLength({ max: 3000 }).withMessage('Keep the details under 3,000 characters.'),
  requiredText('contactInfo', 'Enter who the public can contact about this notice.', isAnnouncement)
    .isLength({ max: 200 }).withMessage('Keep the contact details under 200 characters.')
];

const createStaff = [
  requiredText('name', 'Enter the staff member’s full name.').isLength({ max: 100 }).withMessage('Keep the name under 100 characters.'),
  requiredText('email', 'Enter the staff email address.')
    .isEmail().withMessage('Enter an email address like name@mutiaraconnect.my.').bail()
    .isLength({ max: 150 }).withMessage('Keep the email under 150 characters.')
    .customSanitizer((v) => v.toLowerCase()),
  requiredText('role', 'Choose a role.').isIn(Object.values(ROLES)).withMessage('Choose a role.'),
  body('workZone').if((value, { req }) => req.body.role === ROLES.SUPERVISOR)
    .isIn(ZONES).withMessage('Choose the work zone for this site supervisor.'),
  body('password')
    .custom((v) => typeof v === 'string' && v.length > 0).withMessage('Set a temporary password.').bail()
    .isLength({ min: 10, max: 72 }).withMessage('Use 10 to 72 characters.').bail()
    .custom((v) => /[A-Za-z]/.test(v) && /\d/.test(v)).withMessage('Use at least one letter and one number.')
];

const staffIdParam = [param('staffId').isInt({ min: 1 }).withMessage('Unknown staff account.').toInt()];

const setActive = [
  body('isActive').isBoolean({ strict: true }).withMessage('isActive must be true or false.').toBoolean()
];

const authEvents = [
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 100 }).withMessage('Limit must be 1 to 100.').toInt()
];

module.exports = {
  login, listCases, updateCase, reportCompletion, publishNotice, createStaff, staffIdParam, setActive, authEvents
};
