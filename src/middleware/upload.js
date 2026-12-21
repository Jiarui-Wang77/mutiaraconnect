/*
 * Photo upload for feedback (FR07), with multer.
 *
 * - The file is kept in memory and saved to MySQL, never to the server's
 *   disk, so it cannot be run or served as a script.
 * - At most one file of 5 MB.
 * - The type is checked twice: the declared type must be JPG, PNG or WebP,
 *   and the first bytes of the file must match that format ("magic bytes").
 *   A renamed .exe or .html file therefore fails even if it is called photo.jpg.
 */
const multer = require('multer');

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 12, fieldSize: 5000 },
  fileFilter(req, file, cb) {
    if (file.fieldname === 'photo' && ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    const err = new Error('Attach a JPG, PNG or WebP photo.');
    err.code = 'PHOTO_TYPE';
    cb(err);
  }
});

const photoError = (res, message) => res.status(400).json({
  message: 'Some fields need attention.',
  fieldErrors: { photo: message }
});

function photoUpload(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return photoError(res, 'Choose a photo smaller than 5 MB.');
      if (err.code === 'PHOTO_TYPE' || err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        return photoError(res, 'Attach one JPG, PNG or WebP photo.');
      }
      if (err instanceof multer.MulterError) {
        return res.status(400).json({ message: 'The form could not be read. Check the fields and try again.' });
      }
      return next(err);
    }
    if (req.file) {
      const detected = detectImageType(req.file.buffer);
      if (!detected) return photoError(res, 'This file is not a valid JPG, PNG or WebP image.');
      req.photo = { mimeType: detected, buffer: req.file.buffer };
    }
    next();
  });
}

module.exports = { photoUpload, detectImageType };
