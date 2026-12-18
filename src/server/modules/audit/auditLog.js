'use strict';
// M6 Audit, Backup & Migration — tamper-evident audit log (FR-10, NFR-05)
// Each entry stores the SHA-256 hash of the previous entry, so any edit or
// deletion breaks the chain and is detected by verify().
const crypto = require('crypto');

class AuditLog {
  // entries: rows loaded from the database at start-up; onAppend: persists each new entry.
  constructor({ entries = [], onAppend } = {}) {
    this.entries = entries.map((e) => Object.freeze({ ...e }));
    this.onAppend = onAppend;
  }

  static hash(entry) {
    const { prevHash, seq, at, actor, action, target, detail } = entry;
    return crypto
      .createHash('sha256')
      .update(JSON.stringify({ prevHash, seq, at, actor, action, target, detail }))
      .digest('hex');
  }

  append({ actor, action, target, detail = {} }) {
    const prev = this.entries[this.entries.length - 1];
    const entry = {
      seq: this.entries.length + 1,
      at: new Date().toISOString(),
      actor,
      action,
      target,
      detail,
      prevHash: prev ? prev.hash : 'GENESIS',
    };
    entry.hash = AuditLog.hash(entry);
    if (this.onAppend) this.onAppend(entry); // saved first: an entry is never shown but not stored
    this.entries.push(Object.freeze(entry));
    return entry;
  }

  // The head anchor (sequence number and hash of the newest entry) is saved outside
  // the log, for example with each backup. A chain cut short at the end still links
  // correctly, so only a comparison with a saved anchor reveals the truncation.
  head() {
    const last = this.entries[this.entries.length - 1];
    return last ? { seq: last.seq, hash: last.hash } : { seq: 0, hash: 'GENESIS' };
  }

  verify(anchor) {
    for (let i = 0; i < this.entries.length; i += 1) {
      const e = this.entries[i];
      const expectedPrev = i === 0 ? 'GENESIS' : this.entries[i - 1].hash;
      if (e.prevHash !== expectedPrev || AuditLog.hash(e) !== e.hash) {
        return { valid: false, brokenAt: e.seq };
      }
    }
    if (anchor && anchor.seq > 0) {
      const kept = this.entries[anchor.seq - 1];
      if (!kept || kept.hash !== anchor.hash) {
        return { valid: false, brokenAt: anchor.seq, reason: 'TRUNCATED' };
      }
    }
    return { valid: true, entries: this.entries.length };
  }
}

module.exports = { AuditLog };
