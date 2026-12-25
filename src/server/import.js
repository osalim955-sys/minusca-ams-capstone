'use strict';
// Legacy import (FR-11): `npm run import -- <assets.csv> [<requests.csv>] [--apply]`
// Reads CSV exports of the old Access database or the interim tool. Without --apply it only
// checks the files; with --apply it imports the valid rows in one transaction. Both ways it
// writes import-report.json to AMS_BACKUP_DIR, listing every rejected row and the reason.
// Rules: a barcode is imported once; requests need a known asset, a description, a valid date
// and a known status; old request numbers are kept in the audit log and new ones are issued,
// because numbers in the old files repeat. Stop the AMS service first and take a backup.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('./config');
const { openSqliteStore } = require('./repository/sqliteStore');
const { AuditLog } = require('./modules/audit/auditLog');
const { SrCounter, TRANSITIONS } = require('./modules/faults/lifecycle');

const BARCODE = /^[A-Z0-9][A-Z0-9-]{2,23}$/;
const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW'];
const text = (value, max) => String(value || '').trim().slice(0, max);

// CSV with a header row; handles quoted fields, commas and line breaks inside quotes, and a BOM.
function parseCsv(source) {
  const rows = [[]];
  let field = '';
  let quoted = false;
  const input = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows[rows.length - 1].push(field);
      field = '';
      if (c === '\n') rows.push([]);
    } else field += c;
  }
  rows[rows.length - 1].push(field);
  const [header, ...body] = rows.filter((r) => r.some((f) => f.trim() !== ''));
  const keys = (header || []).map((h) => h.trim().toLowerCase());
  return { keys, records: body.map((r, i) => ({ row: i + 2, ...Object.fromEntries(keys.map((k, j) => [k, r[j]])) })) };
}

function checkAsset(r, known) {
  const barcode = text(r.barcode, 40).toUpperCase();
  if (!BARCODE.test(barcode)) return { reason: 'barcode missing or not valid' };
  if (!text(r.model, 80)) return { reason: 'model missing' };
  if (known.has(barcode)) return { reason: 'duplicate barcode' };
  return { value: { barcode, model: text(r.model, 80), category: text(r.category, 40), section: text(r.section, 60), status: 'IN_SERVICE' } };
}

function checkRequest(r, known) {
  const barcode = text(r.barcode, 40).toUpperCase();
  const loggedAt = new Date(text(r.logged_at, 40));
  const status = text(r.status, 20).toUpperCase().replace(/[\s-]+/g, '_') || 'OPEN';
  const resolvedAt = r.resolved_at ? new Date(text(r.resolved_at, 40)) : null;
  if (!known.has(barcode)) return { reason: `unknown asset "${barcode}"` };
  if (text(r.description, 500).length < 5) return { reason: 'description missing' };
  if (Number.isNaN(loggedAt.getTime())) return { reason: 'logged_at is not a valid date' };
  if (!Object.hasOwn(TRANSITIONS, status)) return { reason: `unknown status "${status}"` };
  if (resolvedAt && !(resolvedAt >= loggedAt)) return { reason: 'resolved_at is not valid or is before logged_at' };
  const priority = text(r.priority, 10).toUpperCase();
  return {
    value: {
      barcode, description: text(r.description, 500), faultClass: null, priority: PRIORITIES.includes(priority) ? priority : 'MEDIUM', status,
      loggedBy: 'legacy import', loggedAt: loggedAt.toISOString(), history: [], ...(resolvedAt ? { resolvedAt: resolvedAt.toISOString() } : {}),
    },
    legacyNumber: text(r.number, 40),
  };
}

function importLegacy(store, sources, { apply = false } = {}) {
  const report = {
    applied: apply, assets: { read: 0, imported: 0, rejected: [] }, requests: { read: 0, imported: 0, rejected: [] },
  };
  const audit = new AuditLog({ entries: store.audit.all(), onAppend: (e) => store.audit.insert(e) });
  const counter = new SrCounter(store.counters.all(), (year, n) => store.counters.save(year, n));
  const seen = new Set(); // barcodes accepted in this run
  const known = { has: (b) => seen.has(b) || store.assets.has(b) };
  const importedBefore = new Set(audit.entries.filter((e) => e.action === 'SR_IMPORTED').map((e) => e.detail.source));
  const parsed = sources.map((s) => ({ name: s.name, ...parseCsv(s.content) }));
  parsed.forEach((f) => {
    if (!f.keys.includes('barcode')) throw new Error(`${f.name}: the header row needs a "barcode" column.`);
  });
  const isRequests = (f) => f.keys.includes('description');

  store.transaction(() => {
    parsed.filter((f) => !isRequests(f)).forEach((f) => f.records.forEach((r) => {
      report.assets.read += 1;
      const { value, reason } = checkAsset(r, known);
      if (reason) { report.assets.rejected.push({ file: f.name, row: r.row, reason }); return; }
      seen.add(value.barcode);
      report.assets.imported += 1;
      if (apply) {
        store.assets.put(value);
        audit.append({ actor: 'legacy import', action: 'ASSET_IMPORTED', target: value.barcode, detail: { source: `${f.name}:${r.row}` } });
      }
    }));
    parsed.filter(isRequests).forEach((f) => f.records.forEach((r) => {
      report.requests.read += 1;
      const source = `${f.name}:${r.row}`;
      const { value, reason, legacyNumber } = checkRequest(r, known);
      const problem = reason || (importedBefore.has(source) ? 'already imported' : null);
      if (problem) { report.requests.rejected.push({ file: f.name, row: r.row, reason: problem }); return; }
      report.requests.imported += 1;
      if (apply) {
        const number = counter.next(new Date(value.loggedAt).getUTCFullYear());
        store.srs.put({ number, ...value });
        audit.append({ actor: 'legacy import', action: 'SR_IMPORTED', target: number, detail: { source, legacyNumber } });
      }
    }));
  });
  return report;
}

function printReport(report) {
  console.log(report.applied ? 'IMPORT APPLIED' : 'CHECK ONLY - nothing was saved. Add --apply to import the valid rows.');
  [['Assets', report.assets], ['Requests', report.requests]].forEach(([label, part]) => {
    console.log(`${label}: ${part.read} read, ${part.imported} ${report.applied ? 'imported' : 'valid'}, ${part.rejected.length} rejected`);
    part.rejected.slice(0, 10).forEach((r) => console.log(`  ${r.file} row ${r.row}: ${r.reason}`));
    if (part.rejected.length > 10) console.log(`  ... and ${part.rejected.length - 10} more in the report file`);
  });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  const config = loadConfig();
  let store;
  try {
    if (files.length === 0) throw new Error('Give at least one CSV file.');
    store = openSqliteStore(config.dbPath);
    const report = importLegacy(store, files.map((f) => ({ name: path.basename(f), content: fs.readFileSync(f, 'utf8') })), { apply: args.includes('--apply') });
    fs.mkdirSync(config.backupDir, { recursive: true });
    const out = path.join(config.backupDir, 'import-report.json');
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    printReport(report);
    console.log(`Report saved to ${out}`);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  } finally {
    if (store) store.close();
  }
}

module.exports = { importLegacy, parseCsv };
