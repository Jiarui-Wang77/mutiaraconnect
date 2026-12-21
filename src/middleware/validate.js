/*
 * Turns express-validator results into the error format the front end
 * already understands: 400 { message, fieldErrors: { field: message } }.
 * The browser checks the same rules first (public/js/app.js, MC.rules),
 * but the server never trusts the browser and checks everything again.
 */
const { validationResult } = require('express-validator');

function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const fieldErrors = {};
  result.array().forEach((e) => {
    const field = e.path || 'form';
    if (!fieldErrors[field]) fieldErrors[field] = e.msg;
  });
  res.status(400).json({ message: 'Some fields need attention.', fieldErrors });
}

module.exports = { validate };
