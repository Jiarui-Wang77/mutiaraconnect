/*
 * Small builders for express-validator chains. Every text field is checked
 * to be a string first, so arrays or objects sent in JSON are rejected.
 */
const { body } = require('express-validator');

const trimIfString = (v) => (typeof v === 'string' ? v.trim() : v);

/**
 * A required text field: must be a non-empty string after trimming.
 * options.when: a condition chain; the field is checked only when it passes.
 */
function requiredText(field, emptyMessage, options = {}) {
  let chain = body(field);
  if (options.when) chain = chain.if(options.when);
  return chain
    .customSanitizer(trimIfString)
    .custom((v) => typeof v === 'string' && v.length > 0).withMessage(emptyMessage)
    .bail();
}

/** An optional text field: empty or missing becomes an empty string. */
function optionalText(field, notTextMessage = 'Enter text only.') {
  return body(field)
    .customSanitizer((v) => (v === undefined || v === null ? '' : trimIfString(v)))
    .isString().withMessage(notTextMessage)
    .bail();
}

const isMalaysianPhone = (v) => /^(\+?60|0)\d{8,10}$/.test(String(v).replace(/[\s-]/g, ''));
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

module.exports = { requiredText, optionalText, isMalaysianPhone, isDate };
