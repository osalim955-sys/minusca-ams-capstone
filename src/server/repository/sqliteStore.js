'use strict';
// SQLite repository (Unit 6). One database file holds every record, so a single online
// backup copies the whole system (NFR-03, FR-12). Every statement is prepared once and
// takes bound parameters, never concatenated input (NFR-05: no SQL injection).
// Uses node:sqlite, built into Node.js 22.13+ — no native add-on to compile on Windows.
const fs = require('fs');
const path = require('path');
const { buildDashboard, hoursBetween } = require('./dashboard');

const SCHEMA_VERSION = 2;
const SCHEMA = `
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, name TEXT,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'TECHNICIAN', 'VIEWER')),
  hash TEXT NOT NULL, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
  must_change INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS assets (
  barcode TEXT PRIMARY KEY, model TEXT NOT NULL, category TEXT, section TEXT, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS service_requests (
  number TEXT PRIMARY KEY, barcode TEXT NOT NULL REFERENCES assets(barcode),
  description TEXT NOT NULL, fault_class TEXT, priority TEXT NOT NULL, status TEXT NOT NULL,
  logged_by TEXT NOT NULL, logged_at TEXT NOT NULL, resolved_at TEXT, turnaround_h REAL,
  history TEXT NOT NULL DEFAULT '[]');
CREATE INDEX IF NOT EXISTS idx_sr_status ON service_requests (status, priority);
CREATE INDEX IF NOT EXISTS idx_sr_turnaround ON service_requests (turnaround_h) WHERE turnaround_h IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sr_barcode ON service_requests (barcode);
CREATE TABLE IF NOT EXISTS write_offs (
  id TEXT PRIMARY KEY, barcode TEXT NOT NULL REFERENCES assets(barcode),
  recommended_by TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS prints (
  print_no INTEGER PRIMARY KEY AUTOINCREMENT, sr_number TEXT NOT NULL REFERENCES service_requests(number),
  copy INTEGER NOT NULL, printed_by TEXT NOT NULL, printed_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
  target TEXT, detail TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sr_counters (year INTEGER PRIMARY KEY, last INTEGER NOT NULL);
`;

// Schema changes since version 1, applied in order when an older database is opened. Each step
// and the new version number are saved together, so an interrupted upgrade starts again cleanly.
const MIGRATIONS = {
  2: 'ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0', // Unit 7: temporary passwords (FR-02)
};

function migrate(db) {
  const row = db.prepare('SELECT version FROM schema_version').get();
  if (!row) {
    db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(SCHEMA_VERSION);
    return;
  }
  if (row.version > SCHEMA_VERSION) {
    throw new Error(`This database has schema version ${row.version}, but this release supports ${SCHEMA_VERSION}. Start the newer release.`);
  }
  for (let v = row.version + 1; v <= SCHEMA_VERSION; v += 1) {
    db.exec(`BEGIN IMMEDIATE; ${MIGRATIONS[v]}; UPDATE schema_version SET version = ${v}; COMMIT;`);
  }
}

// LIKE treats % and _ as wildcards; escape them so a search for "50%" means the text "50%".
const likePattern = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const toUser = (r) => r && {
  id: r.id, username: r.username, name: r.name, role: r.role, hash: r.hash,
  failedAttempts: r.failed_attempts, lockedUntil: r.locked_until, mustChange: Boolean(r.must_change),
};
const toAsset = (r) => r && { barcode: r.barcode, model: r.model, category: r.category, section: r.section, status: r.status };
const toSr = (r) => r && {
  number: r.number, barcode: r.barcode, description: r.description, faultClass: r.fault_class,
  priority: r.priority, status: r.status, loggedBy: r.logged_by, loggedAt: r.logged_at,
  ...(r.resolved_at ? { resolvedAt: r.resolved_at } : {}), history: JSON.parse(r.history),
};
const toWriteOff = (r) => r && { id: r.id, barcode: r.barcode, recommendedBy: r.recommended_by, status: r.status };
const toAudit = (r) => ({
  seq: r.seq, at: r.at, actor: r.actor, action: r.action,
  target: r.target === null ? undefined : r.target, detail: JSON.parse(r.detail),
  prevHash: r.prev_hash, hash: r.hash,
});

function openSqliteStore(file) {
  // Loaded only when a database file is used, so the in-memory store runs on any Node.js version.
  const { DatabaseSync } = require('node:sqlite'); // eslint-disable-line global-require
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  migrate(db);

  const q = (sql) => db.prepare(sql);
  const s = {
    userGet: q('SELECT * FROM users WHERE username = ?'),
    userPut: q(`INSERT INTO users (username, id, name, role, hash, failed_attempts, locked_until, must_change)
      VALUES ($username, $id, $name, $role, $hash, $failed, $locked, $mustChange)
      ON CONFLICT (username) DO UPDATE SET name = $name, role = $role, hash = $hash,
      failed_attempts = $failed, locked_until = $locked, must_change = $mustChange`),
    userAll: q('SELECT * FROM users ORDER BY username'),
    userCount: q('SELECT COUNT(*) AS n FROM users'),
    assetGet: q('SELECT * FROM assets WHERE barcode = ?'),
    assetPut: q(`INSERT INTO assets (barcode, model, category, section, status)
      VALUES ($barcode, $model, $category, $section, $status)
      ON CONFLICT (barcode) DO UPDATE SET model = $model, category = $category, section = $section, status = $status`),
    assetSearch: q(`SELECT * FROM assets WHERE barcode LIKE $p ESCAPE '\\' OR model LIKE $p ESCAPE '\\'
      OR category LIKE $p ESCAPE '\\' OR section LIKE $p ESCAPE '\\' ORDER BY rowid LIMIT $limit OFFSET $offset`),
    assetSearchCount: q(`SELECT COUNT(*) AS n FROM assets WHERE barcode LIKE $p ESCAPE '\\' OR model LIKE $p ESCAPE '\\'
      OR category LIKE $p ESCAPE '\\' OR section LIKE $p ESCAPE '\\'`),
    assetCount: q('SELECT COUNT(*) AS n FROM assets'),
    srGet: q('SELECT * FROM service_requests WHERE number = ?'),
    srPut: q(`INSERT INTO service_requests
      (number, barcode, description, fault_class, priority, status, logged_by, logged_at, resolved_at, turnaround_h, history)
      VALUES ($number, $barcode, $description, $faultClass, $priority, $status, $loggedBy, $loggedAt, $resolvedAt, $turnaround, $history)
      ON CONFLICT (number) DO UPDATE SET fault_class = $faultClass, priority = $priority, status = $status,
      resolved_at = $resolvedAt, turnaround_h = $turnaround, history = $history`),
    srList: q(`SELECT * FROM service_requests WHERE ($status IS NULL OR status = $status) AND ($priority IS NULL OR priority = $priority)
      ORDER BY rowid DESC LIMIT $limit OFFSET $offset`),
    srListCount: q(`SELECT COUNT(*) AS n FROM service_requests WHERE ($status IS NULL OR status = $status)
      AND ($priority IS NULL OR priority = $priority)`),
    srCount: q('SELECT COUNT(*) AS n FROM service_requests'),
    srTally: q('SELECT status, priority, COUNT(*) AS count FROM service_requests GROUP BY status, priority'),
    // Turnaround is stored when a request is resolved and indexed, so the median is read
    // from the index (one or two rows) instead of sorting every resolved request (Unit 6 finding).
    srTimed: q('SELECT COUNT(turnaround_h) AS n FROM service_requests'),
    srMedian: q(`SELECT turnaround_h AS h FROM service_requests WHERE turnaround_h IS NOT NULL
      ORDER BY turnaround_h LIMIT ? OFFSET ?`),
    woGet: q('SELECT * FROM write_offs WHERE id = ?'),
    woPut: q(`INSERT INTO write_offs (id, barcode, recommended_by, status) VALUES ($id, $barcode, $by, $status)
      ON CONFLICT (id) DO UPDATE SET status = $status`),
    woCount: q('SELECT COUNT(*) AS n FROM write_offs'),
    woPendingList: q("SELECT * FROM write_offs WHERE status = 'PENDING' ORDER BY rowid"),
    woPending: q("SELECT COUNT(*) AS n FROM write_offs WHERE status = 'PENDING'"),
    printCopies: q('SELECT COUNT(*) AS n FROM prints WHERE sr_number = ?'),
    printAdd: q('INSERT INTO prints (sr_number, copy, printed_by, printed_at) VALUES (?, ?, ?, ?)'),
    auditAll: q('SELECT * FROM audit_log ORDER BY seq'),
    auditInsert: q(`INSERT INTO audit_log (seq, at, actor, action, target, detail, prev_hash, hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
    counterAll: q('SELECT year, last FROM sr_counters'),
    counterSave: q('INSERT INTO sr_counters (year, last) VALUES (?, ?) ON CONFLICT (year) DO UPDATE SET last = excluded.last'),
  };

  let depth = 0; // re-entrant: only the outermost call opens and commits the transaction
  const transaction = (fn) => {
    if (depth > 0) return fn();
    depth += 1;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      depth -= 1;
    }
  };

  return {
    kind: 'sqlite',
    file,
    users: {
      get: (username) => toUser(s.userGet.get(username)),
      put: (u) => {
        s.userPut.run({
          $username: u.username, $id: u.id, $name: u.name || null, $role: u.role, $hash: u.hash,
          $failed: u.failedAttempts || 0, $locked: u.lockedUntil || null, $mustChange: u.mustChange ? 1 : 0,
        });
      },
      all: () => s.userAll.all().map(toUser),
      count: () => s.userCount.get().n,
    },
    assets: {
      get: (barcode) => toAsset(s.assetGet.get(barcode)),
      has: (barcode) => Boolean(s.assetGet.get(barcode)),
      put: (a) => {
        s.assetPut.run({ $barcode: a.barcode, $model: a.model, $category: a.category || null, $section: a.section || null, $status: a.status });
      },
      search: (text = '', { limit = 200, offset = 0 } = {}) => {
        const $p = likePattern(text);
        return {
          total: s.assetSearchCount.get({ $p }).n,
          items: s.assetSearch.all({ $p, $limit: limit, $offset: offset }).map(toAsset),
        };
      },
      count: () => s.assetCount.get().n,
    },
    srs: {
      get: (number) => toSr(s.srGet.get(number)),
      put: (sr) => {
        s.srPut.run({
          $number: sr.number, $barcode: sr.barcode, $description: sr.description, $faultClass: sr.faultClass || null,
          $priority: sr.priority, $status: sr.status, $loggedBy: sr.loggedBy, $loggedAt: sr.loggedAt,
          $resolvedAt: sr.resolvedAt || null,
          $turnaround: sr.resolvedAt ? hoursBetween(sr.loggedAt, sr.resolvedAt) : null,
          $history: JSON.stringify(sr.history || []),
        });
      },
      list: ({ status = null, priority = null, limit = 200, offset = 0 } = {}) => {
        const where = { $status: status, $priority: priority };
        const total = status || priority ? s.srListCount.get(where).n : s.srCount.get().n;
        return { total, items: s.srList.all({ ...where, $limit: limit, $offset: offset }).map(toSr) };
      },
      count: () => s.srCount.get().n,
    },
    writeOffs: {
      get: (id) => toWriteOff(s.woGet.get(id)),
      pending: () => s.woPendingList.all().map(toWriteOff),
      put: (w) => { s.woPut.run({ $id: w.id, $barcode: w.barcode, $by: w.recommendedBy, $status: w.status }); },
      count: () => s.woCount.get().n,
    },
    prints: {
      add: ({ srNumber, printedBy, printedAt }) => transaction(() => {
        const copyNo = s.printCopies.get(srNumber).n + 1;
        const { lastInsertRowid } = s.printAdd.run(srNumber, copyNo, printedBy, printedAt);
        return { printNo: Number(lastInsertRowid), srNumber, copy: copyNo, printedBy, printedAt };
      }),
    },
    audit: {
      all: () => s.auditAll.all().map(toAudit),
      insert: (e) => {
        s.auditInsert.run(e.seq, e.at, e.actor, e.action, e.target === undefined ? null : String(e.target),
          JSON.stringify(e.detail || {}), e.prevHash, e.hash);
      },
    },
    counters: {
      all: () => s.counterAll.all().map((r) => [r.year, r.last]),
      save: (year, last) => { s.counterSave.run(year, last); },
    },
    dashboard: () => {
      const n = s.srTimed.get().n;
      const middle = n ? s.srMedian.all(2 - (n % 2), Math.floor((n - 1) / 2)).map((r) => r.h) : [];
      return buildDashboard({
        rows: s.srTally.all(),
        medianHours: middle.length ? middle.reduce((a, b) => a + b, 0) / middle.length : null,
        resolvedCount: n,
        assets: s.assetCount.get().n,
        pendingWriteOffs: s.woPending.get().n,
      });
    },
    transaction,
    // Online backup: VACUUM INTO writes a consistent copy while the system keeps running.
    backup: (destFile) => {
      fs.mkdirSync(path.dirname(path.resolve(destFile)), { recursive: true });
      db.prepare('VACUUM INTO ?').run(destFile);
      return destFile;
    },
    close: () => db.close(),
  };
}

module.exports = { openSqliteStore, likePattern, SCHEMA_VERSION };
