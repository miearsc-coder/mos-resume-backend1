/**
 * middleware/rateLimit.js
 *
 * Two limiters:
 *   - globalLimiter   : 100 req / 15 min per IP (general abuse protection)
 *   - generateLimiter : 10 resume generations / hour per IP
 */

const rateLimit = require('express-rate-limit');

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});

const generateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Generation limit reached. Try again in an hour.' },
  keyGenerator: (req) => req.ip,
});

module.exports = { globalLimiter, generateLimiter };
