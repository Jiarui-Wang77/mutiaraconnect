/*
 * Validation for the public API. Messages match MC.rules in public/js/app.js,
 * so a server error looks the same as a browser error next to the field.
 */
const { query, param } = require('express-validator');
const { requiredText, isMalaysianPhone, isDate } = require('./helpers');
const { CATEGORIES, ZONES, NOTICE_TYPES, REFERENCE_PATTERN } = require('../domain/constants');

const listNotices = [
  query('type').optional({ values: 'falsy' }).isIn(NOTICE_TYPES).withMessage('Unknown notice type.'),
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 50 }).withMessage('Limit must be 1 to 50.').toInt()
];

const noticeId = [
  param('noticeId').isInt({ min: 1 }).withMessage('This notice does not exist or has been removed.').toInt()
];

const listClosures = [
  query('when').optional({ values: 'falsy' }).isIn(['all', 'current', 'upcoming']).withMessage('Use all, current or upcoming.')
];

const listSchedule = [
  query('zone').optional({ values: 'falsy' }).isIn(ZONES).withMessage('Unknown work zone.'),
  query('from').optional({ values: 'falsy' }).custom(isDate).withMessage('Use the date format YYYY-MM-DD.'),
  query('to').optional({ values: 'falsy' }).custom(isDate).withMessage('Use the date format YYYY-MM-DD.')
];

// FeedbackCase.validate() on the server (FR06, FR08)
const submitFeedback = [
  requiredText('category', 'Choose the category that best matches the problem.')
    .isIn(CATEGORIES).withMessage('Choose the category that best matches the problem.'),
  requiredText('location', 'Enter where the problem is, such as a road name or landmark.')
    .isLength({ max: 150 }).withMessage('Keep the location under 150 characters.'),
  requiredText('description', 'Describe the problem so the team knows what to check.')
    .isLength({ min: 20 }).withMessage('Add a little more detail. Use at least 20 characters.').bail()
    .isLength({ max: 1000 }).withMessage('Keep the description under 1,000 characters.'),
  requiredText('contactName', 'Enter your name.')
    .isLength({ max: 100 }).withMessage('Keep your name under 100 characters.'),
  requiredText('contactPhone', 'Enter a phone number so the team can reach you.')
    .isLength({ max: 20 }).withMessage('Enter a Malaysian phone number, for example 012-345 6789.').bail()
    .custom(isMalaysianPhone).withMessage('Enter a Malaysian phone number, for example 012-345 6789.'),
  requiredText('contactEmail', 'Enter your email address.')
    .isLength({ max: 150 }).withMessage('Enter an email address like name@example.com.').bail()
    .isEmail().withMessage('Enter an email address like name@example.com.')
];

const referenceNo = [
  param('referenceNo').matches(REFERENCE_PATTERN).withMessage('Enter the reference number in the format MC-2026-0153.')
];

module.exports = { listNotices, noticeId, listClosures, listSchedule, submitFeedback, referenceNo };
