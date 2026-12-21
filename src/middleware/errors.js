/*
 * 404 and error handlers. Unexpected errors are logged on the server, but
 * the response never includes the error message or stack trace, so it does
 * not reveal how the system is built.
 */
const path = require('path');
const HttpError = require('../utils/httpError');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

function apiNotFound(req, res) {
  res.status(404).json({ message: 'Not found.' });
}

function pageNotFound(req, res) {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return;
  const isApi = req.originalUrl.startsWith('/api/');

  let status = 500;
  let body = { message: 'Something went wrong on the server. Try again in a moment.' };

  if (err instanceof HttpError) {
    status = err.status;
    body = { message: err.message, fieldErrors: err.fieldErrors };
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    body = { message: 'The request body is not valid JSON.' };
  } else if (err.type === 'entity.too.large') {
    status = 413;
    body = { message: 'The request is too large.' };
  } else {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  }

  if (isApi) return res.status(status).json(body);
  res.status(status).type('text/plain').send(body.message);
}

module.exports = { apiNotFound, pageNotFound, errorHandler };
