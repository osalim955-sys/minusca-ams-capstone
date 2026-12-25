'use strict';
// In-memory repository. It has exactly the same interface as the SQLite store, so the
// route and module layers do not change when storage is swapped (NFR-04). It is used by
// the automated tests and by AMS_DB_PATH=:memory: (nothing survives a restart).
const { buildDashboard, hoursBetween, median } = require('./dashboard');

const copy = (value) => (value === undefined ? undefined : structuredClone(value));
const page = (list, { limit = 200, offset = 0 } = {}) => list.slice(offset, offset + limit);

function createMemoryStore() {
  const users = new Map();
  const assets = new Map();
  const srs = new Map();
  const writeOffs = new Map();
  const audit = [];
  const counters = new Map();
  const prints = [];

  return {
    kind: 'memory',
    users: {
      get: (username) => copy(users.get(username)),
      put: (user) => { users.set(user.username, copy(user)); },
      all: () => [...users.values()].map(copy),
      count: () => users.size,
    },
    assets: {
      get: (barcode) => copy(assets.get(barcode)),
      has: (barcode) => assets.has(barcode),
      put: (asset) => { assets.set(asset.barcode, copy(asset)); },
      search: (q = '', range) => {
        const needle = q.toLowerCase();
        const list = [...assets.values()].filter(
          (a) => !needle || [a.barcode, a.model, a.category, a.section].some((f) => String(f || '').toLowerCase().includes(needle)),
        );
        return { total: list.length, items: page(list, range).map(copy) };
      },
      count: () => assets.size,
    },
    srs: {
      get: (number) => copy(srs.get(number)),
      put: (sr) => { srs.set(sr.number, copy(sr)); },
      list: ({ status, priority, ...range } = {}) => {
        const list = [...srs.values()].reverse().filter((r) => (!status || r.status === status) && (!priority || r.priority === priority));
        return { total: list.length, items: page(list, range).map(copy) };
      },
      count: () => srs.size,
    },
    writeOffs: {
      get: (id) => copy(writeOffs.get(id)),
      put: (wo) => { writeOffs.set(wo.id, copy(wo)); },
      pending: () => [...writeOffs.values()].filter((w) => w.status === 'PENDING').map(copy),
      count: () => writeOffs.size,
    },
    prints: {
      add: ({ srNumber, printedBy, printedAt }) => {
        const copyNo = prints.filter((p) => p.srNumber === srNumber).length + 1;
        const record = { printNo: prints.length + 1, srNumber, copy: copyNo, printedBy, printedAt };
        prints.push(record);
        return { ...record };
      },
    },
    audit: {
      all: () => audit.map(copy),
      insert: (entry) => { audit.push(copy(entry)); },
    },
    counters: {
      all: () => [...counters.entries()],
      save: (year, last) => { counters.set(year, last); },
    },
    dashboard: () => {
      const tally = new Map();
      const turnaround = [];
      srs.forEach((sr) => {
        const key = `${sr.status}|${sr.priority}`;
        tally.set(key, (tally.get(key) || 0) + 1);
        if (sr.resolvedAt) turnaround.push(hoursBetween(sr.loggedAt, sr.resolvedAt));
      });
      const rows = [...tally.entries()].map(([key, count]) => {
        const [status, priority] = key.split('|');
        return { status, priority, count };
      });
      return buildDashboard({
        rows,
        medianHours: median(turnaround.sort((a, b) => a - b)),
        resolvedCount: turnaround.length,
        assets: assets.size,
        pendingWriteOffs: [...writeOffs.values()].filter((w) => w.status === 'PENDING').length,
      });
    },
    transaction: (fn) => fn(),
    backup: () => {
      throw new Error('Backups need the SQLite store: set AMS_DB_PATH to a database file.');
    },
    close: () => {},
  };
}

module.exports = { createMemoryStore };
