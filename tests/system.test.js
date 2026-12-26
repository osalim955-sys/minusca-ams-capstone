'use strict';
// Unit 7: system tests. Each one starts the real program (server/index.js) as a separate
// process on a SQLite file and uses it only from outside, over HTTP and the command line,
// as a browser or an administrator would. Test-case IDs continue from Unit 6; [ST] marks a
// system test. Every test names the requirement it checks.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const SRC = path.join(__dirname, '..', 'src');
const SYNTHETIC = path.join(__dirname, '..', 'data', 'synthetic');
const USERS = [
  { id: 's1', username: 'admin1', name: 'Admin One', password: 'river-cedar-lantern-41', role: 'ADMIN' },
  { id: 's2', username: 'admin2', name: 'Admin Two', password: 'falcon-mango-summit-63', role: 'ADMIN' },
  { id: 's3', username: 'tech1', name: 'Tech One', password: 'copper-harbor-meadow-27', role: 'TECHNICIAN' },
  { id: 's4', username: 'viewer1', name: 'Viewer One', password: 'amber-delta-willow-58', role: 'VIEWER' },
];
const ASSETS = [
  { barcode: 'ST-LT-0001', model: 'Latitude 5440', category: 'Laptop', section: 'Finance' },
  { barcode: 'ST-PR-0002', model: 'LaserJet M507', category: 'Printer', section: 'Medical' },
  { barcode: 'ST-NW-0003', model: 'Catalyst 9200', category: 'Network', section: 'Engineering' },
];

let tmp;
let seedFile;
const running = new Set();
before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-st-'));
  seedFile = path.join(tmp, 'seed.json');
  fs.writeFileSync(seedFile, JSON.stringify({ users: USERS, assets: ASSETS }));
});
after(() => {
  running.forEach((child) => child.kill('SIGKILL'));
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

const childEnv = (db, extra = {}) => ({
  ...process.env, NODE_OPTIONS: '', PORT: '0', NODE_ENV: 'test', AMS_DB_PATH: db, AMS_BACKUP_DIR: path.join(tmp, 'backups'), AMS_SEED_FILE: seedFile, ...extra,
});

async function boot(db) {
  const child = spawn(process.execPath, [path.join(SRC, 'server', 'index.js')], { env: childEnv(db), stdio: ['ignore', 'pipe', 'pipe'] });
  running.add(child);
  const base = await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      const m = /listening on (http:\/\/\S+)/.exec(String(chunk));
      if (m) resolve(m[1]);
    });
    child.once('exit', (code) => reject(new Error(`server stopped early (${code})`)));
  });
  const raw = (method, url, body, token) => fetch(base + url, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body,
  });
  const call = async (method, url, body, token) => {
    const res = await raw(method, url, body ? JSON.stringify(body) : undefined, token);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (err) { data = { notJson: text }; }
    return { status: res.status, headers: res.headers, body: data };
  };
  const signIn = (username, password = (USERS.find((u) => u.username === username) || {}).password) => call('POST', '/api/auth/login', { username, password });
  const login = async (username) => (await signIn(username)).body.token;
  const stop = (signal = 'SIGTERM') => new Promise((resolve) => {
    child.once('exit', () => { running.delete(child); resolve(); });
    child.kill(signal);
  });
  return { base, raw, call, signIn, login, stop };
}

const cli = (script, args, db) => spawnSync(process.execPath, [path.join(SRC, 'server', script), ...args], { env: childEnv(db), encoding: 'utf8' });

describe('System tests: functional behaviour from the outside', () => {
  it('TC-36 [ST] one repair runs end to end, from registration to a printed report (FR-03 to FR-05, FR-07, FR-08, FR-10)', async () => {
    const sys = await boot(path.join(tmp, 'tc36.db'));
    const tech = await sys.login('tech1');
    const admin = await sys.login('admin1');
    assert.strictEqual((await sys.call('POST', '/api/assets', { barcode: 'ST-DT-0100', model: 'OptiPlex 7010' }, tech)).status, 201);
    const sr = (await sys.call('POST', '/api/srs', { barcode: 'ST-DT-0100', description: 'Computer restarts in a loop', priority: 'HIGH' }, tech)).body;
    assert.match(sr.number, /^SR-\d{4}-\d{5}$/);
    for (const to of ['IN_PROGRESS', 'AWAITING_PARTS', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']) {
      assert.strictEqual((await sys.call('PATCH', `/api/srs/${sr.number}/status`, { to }, tech)).status, 200);
    }
    assert.strictEqual((await sys.call('PATCH', `/api/srs/${sr.number}/status`, { to: 'OPEN' }, tech)).status, 409);
    const print = await sys.call('POST', `/api/srs/${sr.number}/print`, null, tech);
    assert.deepStrictEqual([print.body.printNo, print.body.copy, print.body.request.history.length], ['PRN-000001', 1, 5]);
    assert.strictEqual((await sys.call('GET', '/api/dashboard', null, tech)).body.byStatus.CLOSED, 1);
    assert.strictEqual((await sys.call('GET', '/api/audit/verify', null, admin)).body.valid, true);
    await sys.stop();
  });

  it('TC-37 [ST] an Administrator resets a forgotten password with a one-time temporary password (FR-02)', async () => {
    const sys = await boot(path.join(tmp, 'tc37.db'));
    const admin = await sys.login('admin1');
    const oldSession = await sys.login('tech1');
    assert.strictEqual((await sys.call('POST', '/api/users/tech1/reset-password', null, oldSession)).status, 403);
    const reset = await sys.call('POST', '/api/users/tech1/reset-password', null, admin);
    assert.strictEqual(reset.status, 200);
    assert.ok(reset.body.temporaryPassword.length >= 15);
    assert.strictEqual((await sys.call('GET', '/api/me', null, oldSession)).status, 401); // open sessions end
    assert.strictEqual((await sys.signIn('tech1')).status, 401); // the forgotten password no longer works
    const first = await sys.signIn('tech1', reset.body.temporaryPassword);
    assert.deepStrictEqual([first.status, first.body.mustChangePassword], [200, true]);
    assert.strictEqual((await sys.call('GET', '/api/assets', null, first.body.token)).status, 403); // nothing else until it is changed
    const change = (newPassword) => sys.call('POST', '/api/me/password', { currentPassword: reset.body.temporaryPassword, newPassword }, first.body.token);
    assert.strictEqual((await change('too-short')).status, 400);
    assert.strictEqual((await change('willow-harbor-signal-88')).status, 200);
    assert.strictEqual((await sys.call('GET', '/api/assets', null, first.body.token)).status, 200);
    assert.strictEqual((await sys.signIn('tech1', reset.body.temporaryPassword)).status, 401); // used once only
    await sys.stop();
  });

  it('TC-38 [ST] an Administrator adds a user with a role, who sets a password at first sign-in (FR-01, FR-02)', async () => {
    const sys = await boot(path.join(tmp, 'tc38.db'));
    const admin = await sys.login('admin1');
    const made = await sys.call('POST', '/api/users', { username: 'tech2', name: 'Tech Two', role: 'TECHNICIAN' }, admin);
    assert.strictEqual(made.status, 201);
    assert.strictEqual((await sys.call('POST', '/api/users', { username: 'tech2', name: 'Again', role: 'VIEWER' }, admin)).status, 409);
    assert.strictEqual((await sys.call('POST', '/api/users', { username: 'x9', name: 'Bad role', role: 'ROOT' }, admin)).status, 400);
    const list = await sys.call('GET', '/api/users', null, admin);
    assert.ok(list.body.some((u) => u.username === 'tech2' && u.role === 'TECHNICIAN'));
    assert.ok(!JSON.stringify(list.body).includes('hash'));
    assert.strictEqual((await sys.signIn('tech2', made.body.temporaryPassword)).body.mustChangePassword, true);
    await sys.stop();
  });

  it('TC-39 [ST] asset details can be corrected; the barcode is fixed and the change is audited (FR-03, FR-10)', async () => {
    const sys = await boot(path.join(tmp, 'tc39.db'));
    const tech = await sys.login('tech1');
    const edit = await sys.call('PATCH', '/api/assets/ST-LT-0001', { section: 'Transport', barcode: 'ST-XX-9999' }, tech);
    assert.deepStrictEqual([edit.status, edit.body.section, edit.body.model, edit.body.barcode], [200, 'Transport', 'Latitude 5440', 'ST-LT-0001']);
    assert.strictEqual((await sys.call('PATCH', '/api/assets/ST-LT-0001', { model: '  ' }, tech)).status, 400);
    assert.strictEqual((await sys.call('PATCH', '/api/assets/ST-LT-0001', { section: 'X' }, await sys.login('viewer1'))).status, 403);
    const log = await sys.call('GET', '/api/audit', null, await sys.login('admin1'));
    assert.ok(log.body.some((e) => e.action === 'ASSET_UPDATED' && e.target === 'ST-LT-0001'));
    await sys.stop();
  });

  it('TC-40 [ST] a write-off is recommended once, approved once by someone else, and ends new faults (FR-06)', async () => {
    const sys = await boot(path.join(tmp, 'tc40.db'));
    const a1 = await sys.login('admin1');
    const a2 = await sys.login('admin2');
    const wo = await sys.call('POST', '/api/assets/ST-PR-0002/write-off', null, a1);
    assert.strictEqual(wo.status, 201);
    assert.strictEqual((await sys.call('POST', '/api/assets/ST-PR-0002/write-off', null, a2)).status, 409); // already pending
    assert.strictEqual((await sys.call('POST', `/api/write-offs/${wo.body.id}/approve`, null, a1)).status, 403); // own recommendation
    assert.strictEqual((await sys.call('GET', '/api/write-offs', null, a2)).body.length, 1);
    assert.strictEqual((await sys.call('POST', `/api/write-offs/${wo.body.id}/approve`, null, a2)).status, 200);
    assert.strictEqual((await sys.call('POST', `/api/write-offs/${wo.body.id}/approve`, null, a2)).status, 409); // no second approval
    assert.strictEqual((await sys.call('POST', '/api/srs', { barcode: 'ST-PR-0002', description: 'Paper jam in tray 2' }, a2)).status, 409);
    await sys.stop();
  });

  it('TC-41 [ST] legacy files are checked first, then imported once, with a validation report (FR-11)', async () => {
    const db = path.join(tmp, 'tc41.db');
    const files = [path.join(SYNTHETIC, 'legacy-assets.csv'), path.join(SYNTHETIC, 'legacy-requests.csv')];
    const check = cli('import.js', files, db);
    assert.strictEqual(check.status, 0, check.stderr);
    assert.match(check.stdout, /CHECK ONLY/);
    const apply = cli('import.js', [...files, '--apply'], db);
    assert.strictEqual(apply.status, 0, apply.stderr);
    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'backups', 'import-report.json'), 'utf8'));
    assert.deepStrictEqual(
      [report.assets.read, report.assets.imported, report.assets.rejected.length, report.requests.read, report.requests.imported, report.requests.rejected.length],
      [60, 55, 5, 40, 37, 3],
    );
    const again = cli('import.js', [...files, '--apply'], db);
    assert.match(again.stdout, /Assets: 60 read, 0 imported/); // running it twice adds nothing
    const sys = await boot(db);
    const admin = await sys.login('admin1');
    assert.strictEqual((await sys.call('GET', '/api/assets?limit=500', null, admin)).body.length, 55);
    assert.strictEqual((await sys.call('GET', '/api/audit/verify', null, admin)).body.valid, true);
    await sys.stop();
  });

  it('TC-42 [ST] the request list can be filtered by status and priority (FR-05, NFR-02)', async () => {
    const sys = await boot(path.join(tmp, 'tc42.db'));
    const tech = await sys.login('tech1');
    for (const priority of ['HIGH', 'LOW', 'HIGH']) await sys.call('POST', '/api/srs', { barcode: 'ST-NW-0003', description: 'Port lights are off', priority }, tech);
    const all = (await sys.call('GET', '/api/srs', null, tech)).body;
    await sys.call('PATCH', `/api/srs/${all[0].number}/status`, { to: 'IN_PROGRESS' }, tech);
    const numbers = async (q) => (await sys.call('GET', `/api/srs?${q}`, null, tech)).body.length;
    assert.deepStrictEqual([await numbers('priority=HIGH'), await numbers('status=OPEN'), await numbers('status=OPEN&priority=HIGH')], [2, 2, 1]);
    await sys.stop();
  });
});

describe('System tests: security (NFR-05)', () => {
  it('TC-43 [ST] every endpoint refuses callers without a sign-in or without the right role (FR-01)', async () => {
    const sys = await boot(path.join(tmp, 'tc43.db'));
    const tokens = { none: undefined, viewer: await sys.login('viewer1'), tech: await sys.login('tech1') };
    const read = [['GET', '/api/me'], ['GET', '/api/assets'], ['GET', '/api/assets/ST-LT-0001'], ['GET', '/api/srs'], ['GET', '/api/dashboard']];
    const edit = [['POST', '/api/assets'], ['POST', '/api/srs'], ['PATCH', '/api/srs/SR-2026-00001/status'], ['POST', '/api/assets/ST-LT-0001/write-off'], ['POST', '/api/triage/suggest']];
    const admin = [['GET', '/api/audit'], ['GET', '/api/audit/verify'], ['GET', '/api/audit/head'], ['GET', '/api/metrics'], ['POST', '/api/write-offs/WO-1/approve']];
    for (const [method, url] of [...read, ...edit, ...admin]) {
      assert.strictEqual((await sys.call(method, url, null, tokens.none)).status, 401, `${method} ${url} without sign-in`);
    }
    for (const [method, url] of [...edit, ...admin]) assert.strictEqual((await sys.call(method, url, null, tokens.viewer)).status, 403, `${method} ${url} as Viewer`);
    for (const [method, url] of admin) assert.strictEqual((await sys.call(method, url, null, tokens.tech)).status, 403, `${method} ${url} as Technician`);
    await sys.stop();
  });

  it('TC-44 [ST] malformed input and unknown API addresses get a short JSON error, never internal details', async () => {
    const sys = await boot(path.join(tmp, 'tc44.db'));
    const res = await sys.raw('POST', '/api/auth/login', '{"username": "tech1", ');
    const text = await res.text();
    assert.strictEqual(res.status, 400);
    assert.ok(!/node_modules|SyntaxError|\bat .*\.js/.test(text), 'the error page reveals a stack trace and file paths');
    assert.ok(JSON.parse(text).error);
    const missing = await sys.call('GET', '/api/no-such-address');
    assert.deepStrictEqual([missing.status, typeof missing.body.error], [404, 'string']);
    const page = await sys.call('GET', '/no-such-page'); // the default error page replaced the security policy
    assert.match(page.headers.get('content-security-policy'), /form-action 'self'/);
    await sys.stop();
  });

  it('TC-45 [ST] the time a refused sign-in takes does not reveal whether a username exists', async () => {
    const sys = await boot(path.join(tmp, 'tc45.db'));
    const time = async (name) => {
      const t0 = process.hrtime.bigint();
      await sys.signIn(name, 'not-the-password-00');
      return Number(process.hrtime.bigint() - t0) / 1e6;
    };
    await time('viewer1');
    const known = [await time('viewer1'), await time('admin2'), await time('tech1')].sort((a, b) => a - b)[1];
    const unknown = [await time('nobody1'), await time('nobody2'), await time('nobody3')].sort((a, b) => a - b)[1];
    assert.ok(unknown > known * 0.3, `known name ${known.toFixed(0)} ms, unknown name ${unknown.toFixed(0)} ms`);
    await sys.stop();
  });
});

describe('System tests: reliability and recovery (NFR-03)', () => {
  it('TC-46 [ST] nothing that was confirmed is lost when the server is killed without warning', async () => {
    const db = path.join(tmp, 'tc46.db');
    let sys = await boot(db);
    const tech = await sys.login('tech1');
    const confirmed = [];
    for (let i = 0; i < 25; i += 1) confirmed.push((await sys.call('POST', '/api/srs', { barcode: 'ST-LT-0001', description: `Crash test ${i}` }, tech)).body.number);
    await sys.stop('SIGKILL');
    sys = await boot(db);
    const kept = new Set((await sys.call('GET', '/api/srs', null, await sys.login('tech1'))).body.map((s) => s.number));
    assert.ok(confirmed.every((n) => kept.has(n)));
    assert.strictEqual((await sys.call('GET', '/api/audit/verify', null, await sys.login('admin1'))).body.valid, true);
    await sys.stop();
  });

  it('TC-47 [ST] fifty faults logged at the same moment get fifty different numbers (FR-04)', async () => {
    const sys = await boot(path.join(tmp, 'tc47.db'));
    const tech = await sys.login('tech1');
    const results = await Promise.all(Array.from({ length: 50 }, (_, i) => sys.call('POST', '/api/srs', { barcode: 'ST-LT-0001', description: `Parallel ${i}` }, tech)));
    const last = results.map((r) => Number(r.body.number.slice(-5))).sort((a, b) => a - b);
    assert.deepStrictEqual(last, Array.from({ length: 50 }, (_, i) => i + 1));
    await sys.stop();
  });

  it('TC-48 [ST] restore drill: a backup taken in use starts as a working system and matches its anchor (FR-12)', async () => {
    const db = path.join(tmp, 'tc48.db');
    let sys = await boot(db);
    const tech = await sys.login('tech1');
    await sys.call('POST', '/api/srs', { barcode: 'ST-NW-0003', description: 'Logged before the backup' }, tech);
    const backup = cli('backup.js', [], db); // the server is still running
    assert.strictEqual(backup.status, 0, backup.stderr);
    const file = /Backup written: (.+)/.exec(backup.stdout)[1].trim();
    await sys.call('POST', '/api/srs', { barcode: 'ST-NW-0003', description: 'Logged after the backup' }, tech);
    await sys.stop();
    const restored = path.join(tmp, 'restored.db');
    fs.copyFileSync(file, restored);
    const anchor = JSON.parse(fs.readFileSync(`${file}.anchor.json`, 'utf8'));
    sys = await boot(restored);
    assert.strictEqual((await sys.call('GET', '/api/srs', null, await sys.login('tech1'))).body.length, 1);
    const check = await sys.call('GET', `/api/audit/verify?seq=${anchor.seq}&hash=${anchor.hash}`, null, await sys.login('admin1'));
    assert.strictEqual(check.body.valid, true);
    await sys.stop();
  });
});

describe('System tests: upgrade and import rules', () => {
  it('TC-49 [ST] a v0.6.0 database is upgraded in place, and a newer one is refused (NFR-03)', async () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = path.join(tmp, 'tc49.db');
    const old = new DatabaseSync(db); // the users table exactly as release v0.6.0 created it
    old.exec(`CREATE TABLE schema_version (version INTEGER NOT NULL); INSERT INTO schema_version VALUES (1);
      CREATE TABLE users (username TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, name TEXT, role TEXT NOT NULL,
      hash TEXT NOT NULL, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER);`);
    const { hashPassword } = require('../src/server/middleware/auth');
    old.prepare('INSERT INTO users (username, id, name, role, hash) VALUES (?, ?, ?, ?, ?)').run('old.admin', 'o1', 'Old Admin', 'ADMIN', hashPassword('saffron-anchor-pebble-19'));
    old.close();
    const sys = await boot(db);
    const kept = await sys.signIn('old.admin', 'saffron-anchor-pebble-19');
    assert.deepStrictEqual([kept.status, kept.body.mustChangePassword], [200, false]);
    await sys.stop();
    const newer = new DatabaseSync(db);
    newer.exec('UPDATE schema_version SET version = 99');
    newer.close();
    await assert.rejects(boot(db), /stopped early/);
  });

  it('TC-50 [WB] the import reads quoted fields and rejects each kind of invalid row with a reason (FR-11)', () => {
    const { importLegacy, parseCsv } = require('../src/server/import');
    const { createMemoryStore } = require('../src/server/repository');
    assert.deepStrictEqual(parseCsv('\uFEFFbarcode,model\r\nA-1,"Dell ""5440"", grey"\r\n').records, [{ row: 2, barcode: 'A-1', model: 'Dell "5440", grey' }]);
    const store = createMemoryStore();
    const report = importLegacy(store, [
      { name: 'r.csv', content: 'barcode,description,status,logged_at,resolved_at\nA-01,Will not start,Lost,2025-01-01,\nA-01,Will not start,Closed,2025-01-05,2025-01-01\nA-01,Will not start,In progress,2025-01-05,' },
      { name: 'a.csv', content: 'barcode,model\na-01,Latitude' },
    ], { apply: true });
    assert.deepStrictEqual(report.requests.rejected.map((r) => r.reason), ['unknown status "LOST"', 'resolved_at is not valid or is before logged_at']);
    assert.strictEqual(store.srs.list().items[0].number, 'SR-2025-00001');
    assert.throws(() => importLegacy(store, [{ name: 'x.csv', content: 'code\n1' }]), /needs a "barcode" column/);
  });
});
