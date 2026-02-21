/**
 * middleware/auth.js
 *
 * Verifies that the request carries a valid access token issued after payment.
 * Tokens are simple signed JWTs stored in the Authorization header.
 *
 * Token types:
 *   - "single"  → 1 resume generation, expires 7 days
 *   - "monthly" → unlimited generations, expires 30 days (renewed by webhook)
 */

const crypto = require('crypto');

// Tiny JWT-like signing without a library dependency
// Format: base64(header).base64(payload).base64(hmac)
function sign(payload) {
  const header  = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url');
  const body    = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig     = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'dev-secret')
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verify(token) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'dev-secret')
    .update(`${header}.${body}`)
    .digest('base64url');
  if (sig !== expected) throw new Error('Invalid signature');
  return JSON.parse(Buffer.from(body, 'base64url').toString());
}

// In production, replace this in-memory store with Redis or a DB table
const usedSingleTokens = new Set();

/**
 * requireAccess — Express middleware
 * Checks Authorization: Bearer <token> header.
 * Attaches decoded payload to req.tokenPayload.
 */
function requireAccess(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing access token. Please purchase access first.' });
  }

  let payload;
  try {
    payload = verify(auth.slice(7));
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or tampered token.' });
  }

  // Check expiry
  if (payload.exp && Date.now() > payload.exp) {
    return res.status(401).json({ error: 'Token expired. Please purchase again.' });
  }

  // Single-use: block if already consumed
  if (payload.type === 'single') {
    if (usedSingleTokens.has(payload.jti)) {
      return res.status(403).json({ error: 'This single-use token has already been used.' });
    }
  }

  req.tokenPayload = payload;
  next();
}

/**
 * consumeSingleToken — call after successful generation for single-use tokens
 */
function consumeSingleToken(jti) {
  usedSingleTokens.add(jti);
}

module.exports = { sign, verify, requireAccess, consumeSingleToken };
