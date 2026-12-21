/*
 * An error with an HTTP status. Services throw it; the error handler in
 * middleware/errors.js turns it into JSON: { message, fieldErrors }.
 * The front end shows fieldErrors next to the matching form fields.
 */
class HttpError extends Error {
  constructor(status, message, fieldErrors) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.fieldErrors = fieldErrors || undefined;
  }

  static badRequest(fieldErrors, message = 'Some fields need attention.') {
    return new HttpError(400, message, fieldErrors);
  }

  static notFound(message = 'Not found.') {
    return new HttpError(404, message);
  }

  static forbidden(message = 'Your account does not have access to this action.') {
    return new HttpError(403, message);
  }
}

module.exports = HttpError;
