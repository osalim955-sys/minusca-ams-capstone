'use strict';
// Unit 6: integration tests. They drive the whole stack — HTTP API -> modules -> repository ->
// SQLite file — and restart the system on the same database to prove that records survive.
// Test-case IDs continue from Unit 5 (TC-22 onwards); [IT] marks an integration test.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../src/server/app');
const { openStore, createMemoryStore, openSqliteStore } = require('../src/server/repository');
const { likePattern } = require('../src/server/repository/sqliteStore');
const { median } = require('../src/server/repository/dashboard');
const { loadConfig } = require('../src/server/config');
const { runBackup } = require('../src/server/backup');
const { start, readSeed } = require('../src/server/index');
const { setAccount } = require('../src/server/admin');

const SEED_FILE = path.join(__dirname, '..', 'data', 'synthetic', 'demo-seed.json');
const USERS = [
  { id: 'u1', username: 'admin1', name: 'Admin One', password: 'river-cedar-lantern-41', role: 'ADMIN' },
  { id: 'u2', username: 'admin2', name: 'Admin Two', password: 'falcon-mango-summit-63', role: 'ADMIN' },
  { id: 'u3', username: 'tech1', name: 'Tech One', password: 'copper-harbor-meadow-27', role: 'TECHNICIAN' },
  { id: 'u4', username: 'viewer1', name: 'Viewer One', password: 'amber-delta-willow-58', role: 'VIEWER' },
];
const PASSWORD = Object.fromEntries(USERS.map((u) => [u.username, u.password]));

let tmp;
before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-it-')); });
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

async function withServer(options, fn) {
  const app = createApp({ users: USERS, ...options });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
  const login = async (username) => (await call('POST', '/api/auth/login', { username, password: PASSWORD[username] })).body.token;
  try {
    return await fn({ call, login, app });
  } finally {
    server.close();
  }
}

describe('Repository integration: SQLite persistence (FR-03 to FR-06, FR-10, NFR-03)', () => {
  it('TC-22 [IT] records, numbering, lockout state and the audit chain survive a restart', async () => {
    const file = path.join(tmp, 'restart.db');
    let firstNumber;
    let store = openSqliteStore(file);
    await withServer({ store }, async ({ call, login }) => {
      const tech = await login('tech1');
      assert.strictEqual((await call('POST', '/api/assets', { barcode: 'IT-LT-0001', model: 'Latitude 5440' }, tech)).status, 201);
      const sr = await call('POST', '/api/srs', { barcode: 'IT-LT-0001', description: 'Keyboard not responding' }, tech);
      firstNumber = sr.body.number;
      await call('PATCH', `/api/srs/${firstNumber}/status`, { to: 'IN_PROGRESS' }, tech);
      await call('POST', '/api/auth/login', { username: 'viewer1', password: 'wrong-password-123' });
    });
    store.close();

    store = openSqliteStore(file); // a new process opening the same database file
    await withServer({ store }, async ({ call, login, app }) => {
      const tech = await login('tech1');
      const kept = await call('GET', `/api/assets/IT-LT-0001`, null, tech);
      assert.strictEqual(kept.body.model, 'Latitude 5440');
      const list = await call('GET', '/api/srs', null, tech);
      assert.strictEqual(list.body[0].status, 'IN_PROGRESS');
      assert.strictEqual(list.body[0].history.length, 1);
      const next = await call('POST', '/api/srs', { barcode: 'IT-LT-0001', description: 'Battery swollen' }, tech);
      assert.strictEqual(Number(next.body.number.slice(-5)), Number(firstNumber.slice(-5)) + 1); // never reused
      assert.strictEqual(store.users.get('viewer1').failedAttempts, 1);
      assert.deepStrictEqual(app.locals.audit.verify().valid, true);
    });
    store.close();
  });

  it('TC-23 [IT] hostile input is stored as text, and LIKE wildcards in a search are literal (NFR-05)', async () => {
    const store = openSqliteStore(path.join(tmp, 'inject.db'));
    await withServer({ store }, async ({ call, login }) => {
      const tech = await login('tech1');
      const evil = "Dell'); DROP TABLE assets;--";
      assert.strictEqual((await call('POST', '/api/assets', { barcode: 'IT-PC-0002', model: evil }, tech)).status, 201);
      await call('POST', '/api/assets', { barcode: 'IT-PC-0003', model: 'Toner 50% left' }, tech);
      assert.strictEqual((await call('GET', '/api/assets/IT-PC-0002', null, tech)).body.model, evil);
      const pct = await call('GET', `/api/assets?q=${encodeURIComponent('50%')}`, null, tech);
      assert.deepStrictEqual(pct.body.map((a) => a.barcode), ['IT-PC-0003']);
      assert.strictEqual(likePattern('a_b'), '%a\\_b%');
    });
    store.close();
  });

  it('TC-24 [IT] a failed step rolls the whole transaction back', () => {
    const store = openSqliteStore(path.join(tmp, 'rollback.db'));
    assert.throws(() => store.transaction(() => {
      store.assets.put({ barcode: 'IT-RB-0001', model: 'Half-written', status: 'IN_SERVICE' });
      throw new Error('disk full');
    }), /disk full/);
    assert.strictEqual(store.assets.has('IT-RB-0001'), false);
    store.close();
  });
});

// The same scenario runs on both stores: identical answers prove they share one interface.
for (const kind of ['memory', 'sqlite']) {
  describe(`Reporting on the ${kind} store (FR-07, FR-08, FR-06)`, () => {
    const makeStore = (name) => (kind === 'memory' ? createMemoryStore() : openStore(path.join(tmp, `${name}.db`)));

    it(`TC-25 [IT] prints are numbered per request, logged in the audit chain, and open to every role (${kind})`, async () => {
      const store = makeStore('print');
      await withServer({ store }, async ({ call, login, app }) => {
        const tech = await login('tech1');
        const viewer = await login('viewer1');
        await call('POST', '/api/assets', { barcode: 'IT-PR-0005', model: 'LaserJet M507' }, tech);
        const sr = (await call('POST', '/api/srs', { barcode: 'IT-PR-0005', description: 'Paper jam tray 2' }, tech)).body;
        const first = await call('POST', `/api/srs/${sr.number}/print`, null, tech);
        const second = await call('POST', `/api/srs/${sr.number}/print`, null, viewer);
        assert.strictEqual(first.status, 201);
        assert.deepStrictEqual([first.body.copy, second.body.copy], [1, 2]);
        assert.match(second.body.printNo, /^PRN-\d{6}$/);
        assert.strictEqual(first.body.asset.model, 'LaserJet M507');
        assert.strictEqual(app.locals.audit.entries.filter((e) => e.action === 'SR_PRINTED').length, 2);
        assert.strictEqual((await call('POST', '/api/srs/SR-1999-00001/print', null, tech)).status, 404);
      });
      store.close();
    });

    it(`TC-26 [IT] the dashboard counts open work by priority, median turnaround and pending write-offs (${kind})`, async () => {
      const store = makeStore('dashboard');
      await withServer({ store }, async ({ call, login }) => {
        const tech = await login('tech1');
        const admin = await login('admin1');
        await call('POST', '/api/assets', { barcode: 'IT-DB-0001', model: 'OptiPlex 7010' }, tech);
        const a = (await call('POST', '/api/srs', { barcode: 'IT-DB-0001', description: 'No display', priority: 'HIGH' }, tech)).body;
        await call('POST', '/api/srs', { barcode: 'IT-DB-0001', description: 'Slow start-up', priority: 'LOW' }, tech);
        await call('PATCH', `/api/srs/${a.number}/status`, { to: 'IN_PROGRESS' }, tech);
        await call('PATCH', `/api/srs/${a.number}/status`, { to: 'RESOLVED' }, tech);
        const wo = (await call('POST', '/api/assets/IT-DB-0001/write-off', null, tech)).body;
        const d = (await call('GET', '/api/dashboard', null, tech)).body;
        assert.deepStrictEqual(d.openByPriority, { HIGH: 0, MEDIUM: 0, LOW: 1 });
        assert.strictEqual(d.byStatus.RESOLVED, 1);
        assert.strictEqual(d.resolvedCount, 1);
        assert.ok(d.medianTurnaroundHours >= 0 && d.medianTurnaroundHours < 0.1);
        assert.strictEqual(d.pendingWriteOffs, 1);
        await call('POST', `/api/write-offs/${wo.id}/approve`, null, admin);
        assert.strictEqual((await call('GET', '/api/dashboard', null, tech)).body.pendingWriteOffs, 0);
        assert.strictEqual((await call('GET', '/api/assets/IT-DB-0001', null, tech)).body.status, 'WRITTEN_OFF');
      });
      store.close();
    });
  });
}

describe('API behaviour at scale and in operation (NFR-01, NFR-04)', () => {
  it('TC-27 [IT] lists are paged on the server and report the total in X-Total-Count', async () => {
    const assets = Array.from({ length: 30 }, (_, i) => ({ barcode: `IT-PG-${String(i).padStart(4, '0')}`, model: 'Pager test' }));
    await withServer({ assets }, async ({ call, login }) => {
      const admin = await login('admin1');
      const pageTwo = await call('GET', '/api/assets?limit=10&offset=10', null, admin);
      assert.strictEqual(pageTwo.body.length, 10);
      assert.strictEqual(pageTwo.body[0].barcode, 'IT-PG-0010');
      assert.strictEqual(pageTwo.headers.get('x-total-count'), '30');
      assert.strictEqual((await call('GET', '/api/assets?limit=99999', null, admin)).body.length, 30); // capped, not refused
      const audit = await call('GET', '/api/audit?limit=5', null, admin);
      assert.strictEqual(audit.body.length, 5);
      assert.ok(audit.body[0].seq > audit.body[4].seq); // newest first
    });
  });

  it('TC-28 [IT] the health check is public; run-time metrics are for Administrators only', async () => {
    await withServer({ version: '9.9.9' }, async ({ call, login }) => {
      const health = await call('GET', '/api/health');
      assert.deepStrictEqual([health.status, health.body.status, health.body.version, health.body.storage], [200, 'ok', '9.9.9', 'memory']);
      assert.strictEqual((await call('GET', '/api/metrics', null, await login('tech1'))).status, 403);
      const metrics = await call('GET', '/api/metrics', null, await login('admin1'));
      assert.ok(metrics.body.rssMB > 0 && metrics.body.records.auditEntries >= 2);
    });
  });

  it('TC-29 [IT] a session stops working once it expires', async () => {
    await withServer({ sessionHours: 0.05 / 3600 }, async ({ call, login }) => { // 50 ms
      const token = await login('tech1');
      await new Promise((r) => { setTimeout(r, 80); });
      assert.strictEqual((await call('GET', '/api/me', null, token)).status, 401);
    });
  });
});

describe('Configuration and deployment commands (Unit 6, Part C)', () => {
  it('TC-30 [BB] configuration has safe defaults and rejects invalid or unsafe settings', () => {
    const c = loadConfig({});
    assert.deepStrictEqual([c.port, c.host, c.nodeEnv, c.sessionHours], [8080, '127.0.0.1', 'development', 8]);
    assert.match(c.dbPath, /ams\.db$/);
    assert.strictEqual(loadConfig({ PORT: '3000', AMS_SESSION_HOURS: '12' }).port, 3000);
    assert.throws(() => loadConfig({ PORT: 'eighty' }), /PORT must be a whole number/);
    assert.throws(() => loadConfig({ AMS_SESSION_HOURS: '48' }), /AMS_SESSION_HOURS/);
    assert.throws(() => loadConfig({ NODE_ENV: 'staging' }), /NODE_ENV must be one of/);
    assert.throws(() => loadConfig({ NODE_ENV: 'production', AMS_SEED_FILE: SEED_FILE }), /must not be set/);
    assert.throws(() => loadConfig({ NODE_ENV: 'production', AMS_DB_PATH: ':memory:' }), /needs a database file/);
  });

  it('TC-31 [IT] a backup is a complete database copy whose audit chain matches its saved anchor (FR-12)', () => {
    const env = { AMS_DB_PATH: path.join(tmp, 'live.db'), AMS_BACKUP_DIR: path.join(tmp, 'backups') };
    const store = openSqliteStore(env.AMS_DB_PATH);
    createApp({ store, users: USERS, assets: [{ barcode: 'IT-BK-0001', model: 'Backup me' }] });
    store.close();
    const { file, anchor } = runBackup(env, new Date('2026-12-20T02:00:00Z'));
    assert.match(path.basename(file), /^ams-20261220-020000\.db$/);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(`${file}.anchor.json`, 'utf8')).seq, anchor.seq);
    const restored = openSqliteStore(file);
    const app = createApp({ store: restored });
    assert.strictEqual(restored.assets.get('IT-BK-0001').model, 'Backup me');
    assert.deepStrictEqual(app.locals.audit.verify(anchor).valid, true);
    restored.close();
    assert.throws(() => runBackup({ AMS_DB_PATH: ':memory:' }), /Nothing to back up/);
    assert.throws(() => createMemoryStore().backup('x.db'), /SQLite store/);
  });

  it('TC-32 [IT] the start command serves the interface and API from the configured settings', async () => {
    const { server, store } = start({ PORT: '0', AMS_DB_PATH: ':memory:', AMS_SEED_FILE: SEED_FILE, NODE_ENV: 'test' });
    await new Promise((r) => { server.once('listening', r); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(`${base}/`);
    assert.match(await page.text(), /<title>AMS/);
    assert.strictEqual((await (await fetch(`${base}/api/health`)).json()).storage, 'memory');
    assert.strictEqual(store.assets.count() > 0, true);
    await new Promise((r) => { server.close(r); });
    assert.throws(() => readSeed(path.join(tmp, 'bad-seed.json')), /ENOENT/);
    fs.writeFileSync(path.join(tmp, 'weak.json'), JSON.stringify({ users: [{ username: 'x', password: 'short' }] }));
    assert.throws(() => readSeed(path.join(tmp, 'weak.json')), /at least 15 characters/);
  });

  it('TC-33 [WB] the median handles empty, odd and even lists', () => {
    assert.deepStrictEqual([median([]), median([1, 5, 9]), median([1, 2, 3, 10])], [null, 5, 2.5]);
  });

  it('TC-34 [WB] the indexed SQLite median equals the in-memory median for an even count', () => {
    const stores = [createMemoryStore(), openSqliteStore(path.join(tmp, 'median.db'))];
    const results = stores.map((store) => {
      store.assets.put({ barcode: 'IT-MD-0001', model: 'Median', status: 'IN_SERVICE' });
      [1, 2, 3, 10].forEach((hours, i) => store.srs.put({
        number: `SR-2026-0000${i + 1}`, barcode: 'IT-MD-0001', description: 'Timed repair', priority: 'LOW', status: 'RESOLVED',
        loggedBy: 'tech1', loggedAt: '2026-12-01T08:00:00.000Z', resolvedAt: new Date(Date.parse('2026-12-01T08:00:00Z') + hours * 3600000).toISOString(), history: [],
      }));
      const d = store.dashboard();
      store.close();
      return [d.medianTurnaroundHours, d.resolvedCount];
    });
    assert.deepStrictEqual(results, [[2.5, 4], [2.5, 4]]);
  });

  it('TC-35 [IT] the console creates the first Administrator and resets a locked account, both audited (FR-02)', async () => {
    const store = openSqliteStore(path.join(tmp, 'accounts.db'));
    assert.match(setAccount(store, { action: 'create', username: 'omar.admin', name: 'Omar', password: 'harbor-lantern-cedar-90' }), /created/);
    assert.throws(() => setAccount(store, { action: 'create', username: 'omar.admin', password: 'harbor-lantern-cedar-90' }), /already exists/);
    assert.throws(() => setAccount(store, { action: 'reset', username: 'nobody', password: 'harbor-lantern-cedar-90' }), /No user/);
    assert.throws(() => setAccount(store, { action: 'create', username: 'x', password: 'short' }), /at least 15/);
    assert.throws(() => setAccount(store, { action: 'delete', username: 'x', password: 'harbor-lantern-cedar-90' }), /Use "create" or "reset"/);
    assert.throws(() => setAccount(store, { action: 'reset', password: 'harbor-lantern-cedar-90' }), /Give a username/);
    store.users.put({ ...store.users.get('omar.admin'), failedAttempts: 0, lockedUntil: Date.now() + 600000 });
    assert.match(setAccount(store, { action: 'reset', username: 'omar.admin', password: 'meadow-summit-falcon-77' }), /unlocked/);
    await withServer({ store }, async ({ call, app }) => {
      const ok = await call('POST', '/api/auth/login', { username: 'omar.admin', password: 'meadow-summit-falcon-77' });
      assert.deepStrictEqual([ok.status, ok.body.role], [200, 'ADMIN']);
      assert.deepStrictEqual(app.locals.audit.entries.slice(0, 2).map((e) => e.action), ['ADMIN_CREATED', 'PASSWORD_RESET']);
      assert.strictEqual(app.locals.audit.verify().valid, true);
    });
    store.close();
  });
});
