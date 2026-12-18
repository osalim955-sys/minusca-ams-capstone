'use strict';
// Configuration (Unit 6). Every setting comes from an environment variable with a safe
// default, so one build runs unchanged on a laptop, in CI, in Docker and on the workshop
// server. Settings are checked at start-up: a wrong value stops the system with a clear
// message instead of failing later in use. See docs/deployment/configuration.md.
const path = require('path');
const pkg = require('../package.json');

const REPO_ROOT = path.join(__dirname, '..', '..');
const ENVIRONMENTS = ['development', 'test', 'production'];

function toInt(name, raw, fallback, min, max) {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max} (got "${raw}").`);
  }
  return n;
}

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  if (!ENVIRONMENTS.includes(nodeEnv)) throw new Error(`NODE_ENV must be one of ${ENVIRONMENTS.join(', ')} (got "${nodeEnv}").`);
  const dbPath = env.AMS_DB_PATH || path.join(REPO_ROOT, 'data', 'live', 'ams.db');
  const seedFile = env.AMS_SEED_FILE || '';
  // Synthetic demo data must never be loaded into the production database.
  if (nodeEnv === 'production' && seedFile) throw new Error('AMS_SEED_FILE must not be set when NODE_ENV=production.');
  if (nodeEnv === 'production' && dbPath === ':memory:') throw new Error('Production needs a database file: set AMS_DB_PATH.');
  return Object.freeze({
    nodeEnv,
    port: toInt('PORT', env.PORT, 8080, 0, 65535),
    host: env.HOST || '127.0.0.1',
    dbPath,
    backupDir: env.AMS_BACKUP_DIR || path.join(REPO_ROOT, 'data', 'backups'),
    seedFile,
    sessionHours: toInt('AMS_SESSION_HOURS', env.AMS_SESSION_HOURS, 8, 1, 24),
    version: pkg.version,
  });
}

module.exports = { loadConfig, REPO_ROOT };
