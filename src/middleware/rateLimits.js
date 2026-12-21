/*
 * Rate limiting (brute-force and spam protection), per client IP address.
 * Created by functions so every app instance (and every test) starts with
 * empty counters.
 */
const { rateLimit } = require('express-rate-limit');

const common = { standardHeaders: 'draft-8', legacyHeaders: false };

// 5 failed sign-ins per 15 minutes. Successful sign-ins are not counted.
function createLoginLimiter() {
  return rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    message: { message: 'Too many failed sign-in attempts. Wait 15 minutes and try again.' }
  });
}

// 10 feedback submissions per hour, which is plenty for a real resident.
function createFeedbackLimiter() {
  return rateLimit({
    ...common,
    windowMs: 60 * 60 * 1000,
    limit: 10,
    message: { message: 'You have sent a lot of feedback in a short time. Try again in an hour.' }
  });
}

module.exports = { createLoginLimiter, createFeedbackLimiter };
