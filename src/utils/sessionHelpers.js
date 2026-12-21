/*
 * Promise versions of the express-session callbacks.
 */
const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
const save = (req) => new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));
const destroy = (req) => new Promise((resolve, reject) => {
  if (!req.session) return resolve();
  req.session.destroy((err) => (err ? reject(err) : resolve()));
});

module.exports = { regenerate, save, destroy };
