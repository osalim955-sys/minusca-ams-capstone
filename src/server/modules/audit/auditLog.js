'use strict';
// M6 Audit, Backup & Migration — tamper-evident audit log (FR-10, NFR-05)
// Each entry stores the SHA-256 hash of the previous entry, so any edit or
// deletion breaks the chain and is detected by verify().
const crypto = require('crypto');

class AuditLog {
  constructor() {
    this.entries = [];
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
    this.entries.push(Object.freeze(entry));
    return entry;
  }

  verify() {
    for (let i = 0; i < this.entries.length; i += 1) {
      const e = this.entries[i];
      const expectedPrev = i === 0 ? 'GENESIS' : this.entries[i - 1].hash;
      if (e.prevHash !== expectedPrev || AuditLog.hash(e) !== e.hash) {
        return { valid: false, brokenAt: e.seq };
      }
    }
    return { valid: true, entries: this.entries.length };
  }
}

module.exports = { AuditLog };
