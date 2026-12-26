'use strict';
// M1 Identity & Access — password hashing, lockout and role-based access (FR-01, FR-02, NFR-05)
const crypto = require('crypto');

const ROLES = Object.freeze({ ADMIN: 'ADMIN', TECHNICIAN: 'TECHNICIAN', VIEWER: 'VIEWER' });
const MIN_PASSWORD_LENGTH = 15; // NIST SP 800-63B-4 minimum when a password is the only factor
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const digest = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${digest}`;
}

// A damaged or missing stored hash refuses the sign-in (returns false) rather than
// throwing, so one corrupt record cannot crash the login route.
function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [salt, digest] = stored.split(':');
  if (!salt || !digest) return false;
  const expected = Buffer.from(digest, 'hex');
  if (expected.length !== 64) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  return crypto.timingSafeEqual(candidate, expected);
}

function validateNewPassword(password, blocklist = []) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (blocklist.includes(password.toLowerCase())) return 'Password is too common.';
  return null;
}

// One-time temporary password for a new or reset account (FR-02): 16 random characters in
// groups of four, without look-alikes (0/O, 1/I/L), so it can be read out or written down.
const TEMP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function temporaryPassword() {
  const chars = Array.from({ length: 16 }, () => TEMP_ALPHABET[crypto.randomInt(TEMP_ALPHABET.length)]).join('');
  return chars.match(/.{4}/g).join('-');
}

// Records failed sign-ins and locks the account after MAX_FAILED_ATTEMPTS.
function registerFailure(user, now = Date.now()) {
  user.failedAttempts = (user.failedAttempts || 0) + 1;
  if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    user.lockedUntil = now + LOCK_MINUTES * 60 * 1000;
    user.failedAttempts = 0;
  }
}

function isLocked(user, now = Date.now()) {
  return Boolean(user.lockedUntil && user.lockedUntil > now);
}

// Deny by default: a route must name the roles that may use it.
function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in required' });
    if (!allowed.includes(req.user.role)) return res.status(403).json({ error: 'Not permitted for your role' });
    return next();
  };
}

module.exports = {
  ROLES,
  hashPassword,
  verifyPassword,
  validateNewPassword,
  temporaryPassword,
  registerFailure,
  isLocked,
  requireRole,
  MIN_PASSWORD_LENGTH,
};
