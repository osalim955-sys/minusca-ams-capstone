'use strict';
// Online backup (FR-12, NFR-03): `npm run backup` writes a consistent copy of the database to
// AMS_BACKUP_DIR while the system keeps running, plus the audit head anchor taken at the same
// moment. Restoring a backup and checking it against its anchor reveals any lost audit entries.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('./config');
const { openSqliteStore } = require('./repository/sqliteStore');
const { AuditLog } = require('./modules/audit/auditLog');

function runBackup(env = process.env, now = new Date()) {
  const config = loadConfig(env);
  if (config.dbPath === ':memory:') throw new Error('Nothing to back up: AMS_DB_PATH is ":memory:".');
  const store = openSqliteStore(config.dbPath);
  try {
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
    const file = path.join(config.backupDir, `ams-${stamp}.db`);
    store.backup(file);
    const anchor = new AuditLog({ entries: store.audit.all() }).head();
    fs.writeFileSync(`${file}.anchor.json`, JSON.stringify({ ...anchor, takenAt: now.toISOString() }, null, 2));
    return { file, anchor };
  } finally {
    store.close();
  }
}

if (require.main === module) {
  const { file, anchor } = runBackup();
  console.log(`Backup written: ${file}`);
  console.log(`Audit head anchor: seq ${anchor.seq}, hash ${anchor.hash.slice(0, 16)}...`);
}

module.exports = { runBackup };
