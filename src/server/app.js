'use strict';
// AMS — Express application (layered: routes -> module services -> repository).
// Unit 6 integration: routes read and write through a repository ("store"). The SQLite store
// keeps records on disk; the in-memory store has the same interface and serves the tests, so
// the route and module layers do not change when storage is swapped (NFR-04).
const express = require('express');
const crypto = require('crypto');
const {
  ROLES, hashPassword, verifyPassword, validateNewPassword, temporaryPassword, registerFailure, isLocked, requireRole,
} = require('./middleware/auth');
const { TRANSITIONS, canTransition, SrCounter, canApproveWriteOff } = require('./modules/faults/lifecycle');
const { AuditLog } = require('./modules/audit/auditLog');
const { buildIndex, suggest } = require('./modules/triage/triage');
const { createMemoryStore } = require('./repository/memoryStore');

const FAULT_CLASSES = Object.freeze(['HARDWARE', 'SOFTWARE', 'NETWORK', 'PRINTER', 'PERIPHERAL']);
const PRIORITIES = Object.freeze(['HIGH', 'MEDIUM', 'LOW']);
const BARCODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,23}$/;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const ALL_ROLES = [ROLES.ADMIN, ROLES.TECHNICIAN, ROLES.VIEWER];
const EDITORS = [ROLES.ADMIN, ROLES.TECHNICIAN];
const PAGE_DEFAULT = 200;
const PAGE_MAX = 500;

// Input validation (NFR-05): trim, bound the length, reject anything that is not text.
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

// Last handlers in the chain: an unknown address or a failed request gets a short JSON message.
// Without them Express answers with its own HTML page, which can list server file paths and
// replaces the Content-Security-Policy with a weaker one (found by the ZAP rescan in Unit 7).
function finishApp(app) {
  app.use((req, res) => res.status(404).json({ error: 'Unknown address' }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars -- Express needs four parameters
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err); // full detail stays in the server log
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server' : 'The request could not be read' });
  });
  return app;
}

// Server-side paging (NFR-01, NFR-04): lists never send more than PAGE_MAX records at once.
function pageParams(query) {
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || PAGE_DEFAULT, 1), PAGE_MAX);
  const offset = Math.max(Number.parseInt(query.offset, 10) || 0, 0);
  return { limit, offset };
}

function createApp({
  users = [], assets = [], resolvedCases = [], requests = [],
  store = createMemoryStore(), sessionHours = 8, version = 'dev',
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  const sessions = new Map(); // held in memory: a restart signs everyone out
  const sessionMs = sessionHours * 60 * 60 * 1000;
  const startedAt = Date.now();
  const audit = new AuditLog({ entries: store.audit.all(), onAppend: (e) => store.audit.insert(e) });
  const counter = new SrCounter(store.counters.all(), (year, n) => store.counters.save(year, n));
  const triageIndex = buildIndex(resolvedCases);
  // Unknown usernames are checked against this hash, so a refused sign-in always costs the
  // same time and does not reveal which usernames exist (NFR-05).
  const decoyHash = hashPassword(crypto.randomBytes(16).toString('hex'));

  // Accounts are created once; on later starts the stored record (and its lockout state) wins.
  users.forEach((u) => {
    if (!store.users.get(u.username)) {
      store.users.put({ id: u.id, username: u.username, name: u.name, role: u.role, hash: hashPassword(u.password), failedAttempts: 0, lockedUntil: null });
    }
  });

  const srView = (sr) => {
    const asset = store.assets.get(sr.barcode);
    return { ...sr, model: asset ? asset.model : null, allowedNext: TRANSITIONS[sr.status] || [] };
  };

  // Security headers (NFR-05)
  app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'");
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });

  // Session lookup from bearer token; sessions expire after AMS_SESSION_HOURS.
  app.use((req, res, next) => {
    const token = (req.get('authorization') || '').replace('Bearer ', '');
    let session = sessions.get(token);
    if (session && session.expiresAt <= Date.now()) {
      sessions.delete(token);
      session = null;
    }
    req.token = token;
    req.user = session ? session.user : null;
    // A temporary password opens one door only: choosing a new password (FR-02).
    if (req.user && req.user.mustChange && !['/api/me', '/api/me/password', '/api/auth/logout'].includes(req.path)) {
      return res.status(403).json({ error: 'Change your temporary password first' });
    }
    return next();
  });
  const endSessions = (username, exceptToken) => sessions.forEach((s, token) => {
    if (s.user.username === username && token !== exceptToken) sessions.delete(token);
  });

  // ---------------- Operations: health check for deployment and monitoring ----------------
  app.get('/api/health', (req, res) => res.json({
    status: 'ok', version, storage: store.kind, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
  }));

  app.get('/api/metrics', requireRole(ROLES.ADMIN), (req, res) => {
    const mem = process.memoryUsage();
    const mb = (bytes) => Math.round((bytes / 1048576) * 10) / 10;
    return res.json({
      rssMB: mb(mem.rss),
      heapUsedMB: mb(mem.heapUsed),
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      records: { assets: store.assets.count(), serviceRequests: store.srs.count(), auditEntries: audit.entries.length },
    });
  });

  // ---------------- M1 Identity & Access (FR-01, NFR-05) ----------------
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const user = typeof username === 'string' ? store.users.get(username) : undefined;
    if (!user) {
      verifyPassword(String(password), decoyHash);
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (isLocked(user)) return res.status(423).json({ error: 'Account locked; try later' });
    if (!verifyPassword(String(password), user.hash)) {
      registerFailure(user);
      store.transaction(() => {
        store.users.put(user);
        audit.append({ actor: username, action: 'LOGIN_FAILED', target: username });
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    user.failedAttempts = 0;
    const token = crypto.randomBytes(32).toString('hex');
    const session = { id: user.id, username, role: user.role, name: user.name || username, mustChange: Boolean(user.mustChange) };
    sessions.set(token, { user: session, expiresAt: Date.now() + sessionMs });
    store.transaction(() => {
      store.users.put(user);
      audit.append({ actor: username, action: 'LOGIN', target: username });
    });
    return res.json({ token, role: user.role, username, name: session.name, mustChangePassword: session.mustChange });
  });

  app.post('/api/auth/logout', requireRole(...ALL_ROLES), (req, res) => {
    sessions.delete(req.token);
    audit.append({ actor: req.user.username, action: 'LOGOUT', target: req.user.username });
    return res.json({ ok: true });
  });

  app.get('/api/me', requireRole(...ALL_ROLES), (req, res) => res.json(req.user));

  app.post('/api/me/password', requireRole(...ALL_ROLES), (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const user = store.users.get(req.user.username);
    if (!verifyPassword(String(currentPassword), user.hash)) return res.status(403).json({ error: 'The current password is not correct' });
    const problem = validateNewPassword(newPassword);
    if (problem) return res.status(400).json({ error: problem });
    if (newPassword === currentPassword) return res.status(400).json({ error: 'Choose a password you have not just used' });
    store.transaction(() => {
      store.users.put({ ...user, hash: hashPassword(newPassword), mustChange: false });
      audit.append({ actor: user.username, action: 'PASSWORD_CHANGED', target: user.username });
    });
    req.user.mustChange = false;
    endSessions(user.username, req.token);
    return res.json({ ok: true });
  });

  // User administration. The temporary password is shown once and never stored in clear.
  app.get('/api/users', requireRole(ROLES.ADMIN), (req, res) => res.json(store.users.all().map((u) => ({
    username: u.username, name: u.name, role: u.role, locked: isLocked(u), mustChange: Boolean(u.mustChange),
  }))));

  app.post('/api/users', requireRole(ROLES.ADMIN), (req, res) => {
    const input = req.body || {};
    const username = cleanText(input.username, 32).toLowerCase();
    const name = cleanText(input.name, 80);
    if (!USERNAME_PATTERN.test(username) || !name || !ALL_ROLES.includes(input.role)) {
      return res.status(400).json({ error: 'A valid username, full name and role are required' });
    }
    if (store.users.get(username)) return res.status(409).json({ error: 'Username already exists' });
    const temporary = temporaryPassword();
    store.transaction(() => {
      store.users.put({ id: `u-${crypto.randomUUID()}`, username, name, role: input.role, hash: hashPassword(temporary), failedAttempts: 0, lockedUntil: null, mustChange: true });
      audit.append({ actor: req.user.username, action: 'USER_CREATED', target: username, detail: { role: input.role } });
    });
    return res.status(201).json({ username, name, role: input.role, temporaryPassword: temporary });
  });

  app.post('/api/users/:username/reset-password', requireRole(ROLES.ADMIN), (req, res) => {
    const user = store.users.get(req.params.username);
    if (!user) return res.status(404).json({ error: 'Not found' });
    if (user.username === req.user.username) return res.status(409).json({ error: 'Ask another Administrator, or use the server console' });
    const temporary = temporaryPassword();
    store.transaction(() => {
      store.users.put({ ...user, hash: hashPassword(temporary), failedAttempts: 0, lockedUntil: null, mustChange: true });
      audit.append({ actor: req.user.username, action: 'PASSWORD_RESET', target: user.username, detail: { temporary: true } });
    });
    endSessions(user.username);
    return res.json({ username: user.username, temporaryPassword: temporary });
  });

  // ---------------- M2 Asset Registry (FR-03) ----------------
  const addAsset = (input, actor) => {
    const barcode = cleanText(input.barcode, 24).toUpperCase();
    const model = cleanText(input.model, 80);
    if (!BARCODE_PATTERN.test(barcode) || !model) return { status: 400, body: { error: 'A valid barcode and model are required' } };
    if (store.assets.has(barcode)) return { status: 409, body: { error: 'Barcode already registered' } };
    const asset = {
      barcode,
      model,
      category: cleanText(input.category, 40),
      section: cleanText(input.section, 60),
      status: 'IN_SERVICE',
    };
    store.transaction(() => {
      store.assets.put(asset);
      audit.append({ actor, action: 'ASSET_CREATED', target: barcode });
    });
    return { status: 201, body: asset };
  };

  app.post('/api/assets', requireRole(...EDITORS), (req, res) => {
    const result = addAsset(req.body || {}, req.user.username);
    return res.status(result.status).json(result.body);
  });

  app.get('/api/assets', requireRole(...ALL_ROLES), (req, res) => {
    const { total, items } = store.assets.search(cleanText(req.query.q, 60), pageParams(req.query));
    res.set('X-Total-Count', String(total));
    return res.json(items);
  });

  app.get('/api/assets/:barcode', requireRole(...ALL_ROLES), (req, res) => {
    const asset = store.assets.get(req.params.barcode);
    return asset ? res.json(asset) : res.status(404).json({ error: 'Not found' });
  });

  // Corrects an asset's details. The barcode identifies the record and never changes.
  app.patch('/api/assets/:barcode', requireRole(...EDITORS), (req, res) => {
    const asset = store.assets.get(req.params.barcode);
    if (!asset) return res.status(404).json({ error: 'Not found' });
    const limits = { model: 80, category: 40, section: 60 };
    const changed = {};
    Object.entries(limits).forEach(([field, max]) => {
      if ((req.body || {})[field] === undefined) return;
      const value = cleanText(req.body[field], max);
      if (value !== (asset[field] || '')) changed[field] = { from: asset[field] || '', to: value };
    });
    if (changed.model && !changed.model.to) return res.status(400).json({ error: 'A valid barcode and model are required' });
    if (Object.keys(changed).length === 0) return res.json(asset);
    Object.entries(changed).forEach(([field, { to }]) => { asset[field] = to; });
    store.transaction(() => {
      store.assets.put(asset);
      audit.append({ actor: req.user.username, action: 'ASSET_UPDATED', target: asset.barcode, detail: changed });
    });
    return res.json(asset);
  });

  // ---------------- M3 Fault Logging & Service Requests (FR-04, FR-05, FR-06) ----------------
  const addRequest = (input, actor) => {
    const barcode = cleanText(input.barcode, 24).toUpperCase();
    const description = cleanText(input.description, 500);
    const asset = store.assets.get(barcode);
    if (!asset) return { status: 400, body: { error: 'Unknown asset' } };
    if (asset.status === 'WRITTEN_OFF') return { status: 409, body: { error: 'This asset has been written off' } };
    if (description.length < 5) return { status: 400, body: { error: 'Describe the fault (at least 5 characters)' } };
    const faultClass = FAULT_CLASSES.includes(input.faultClass) ? input.faultClass : null;
    const priority = PRIORITIES.includes(input.priority) ? input.priority : 'MEDIUM';
    // Number, record and audit entry are written in one transaction: all or nothing.
    const sr = store.transaction(() => {
      const created = {
        number: counter.next(),
        barcode,
        description,
        faultClass,
        priority,
        status: 'OPEN',
        loggedBy: actor,
        loggedAt: new Date().toISOString(),
        history: [],
      };
      store.srs.put(created);
      audit.append({ actor, action: 'SR_CREATED', target: created.number });
      return created;
    });
    return { status: 201, body: sr };
  };

  const moveRequest = (sr, to, actor) => {
    if (!canTransition(sr.status, to)) return { status: 409, body: { error: `Cannot move from ${sr.status} to ${to}` } };
    const at = new Date().toISOString();
    sr.history.push({ from: sr.status, to, by: actor, at });
    sr.status = to;
    if (to === 'RESOLVED' && !sr.resolvedAt) sr.resolvedAt = at; // first resolution sets turnaround (FR-08)
    store.transaction(() => {
      store.srs.put(sr);
      audit.append({ actor, action: 'SR_STATUS', target: sr.number, detail: { to } });
    });
    return { status: 200, body: sr };
  };

  app.get('/api/srs', requireRole(...ALL_ROLES), (req, res) => {
    const status = Object.hasOwn(TRANSITIONS, req.query.status || '') ? req.query.status : null;
    const priority = PRIORITIES.includes(req.query.priority) ? req.query.priority : null;
    const { total, items } = store.srs.list({ status, priority, ...pageParams(req.query) });
    res.set('X-Total-Count', String(total));
    return res.json(items.map(srView));
  });

  app.post('/api/srs', requireRole(...EDITORS), (req, res) => {
    const result = addRequest(req.body || {}, req.user.username);
    return res.status(result.status).json(result.status === 201 ? srView(result.body) : result.body);
  });

  app.patch('/api/srs/:number/status', requireRole(...EDITORS), (req, res) => {
    const sr = store.srs.get(req.params.number);
    if (!sr) return res.status(404).json({ error: 'Not found' });
    const result = moveRequest(sr, (req.body || {}).to, req.user.username);
    return res.status(result.status).json(result.status === 200 ? srView(result.body) : result.body);
  });

  // ---------------- M4 Reporting: numbered, logged service report (FR-07) and dashboard (FR-08) ----------------
  app.post('/api/srs/:number/print', requireRole(...ALL_ROLES), (req, res) => {
    const sr = store.srs.get(req.params.number);
    if (!sr) return res.status(404).json({ error: 'Not found' });
    const record = store.transaction(() => {
      const p = store.prints.add({ srNumber: sr.number, printedBy: req.user.username, printedAt: new Date().toISOString() });
      audit.append({ actor: req.user.username, action: 'SR_PRINTED', target: sr.number, detail: { printNo: p.printNo, copy: p.copy } });
      return p;
    });
    return res.status(201).json({
      printNo: `PRN-${String(record.printNo).padStart(6, '0')}`,
      copy: record.copy,
      printedBy: req.user.name,
      printedAt: record.printedAt,
      request: srView(sr),
      asset: store.assets.get(sr.barcode) || null,
    });
  });

  app.get('/api/dashboard', requireRole(...ALL_ROLES), (req, res) => res.json(store.dashboard()));

  // ---------------- Write-offs with segregation of duties (FR-06) ----------------
  app.post('/api/assets/:barcode/write-off', requireRole(ROLES.TECHNICIAN, ROLES.ADMIN), (req, res) => {
    const asset = store.assets.get(req.params.barcode);
    if (!asset) return res.status(404).json({ error: 'Not found' });
    if (asset.status === 'WRITTEN_OFF') return res.status(409).json({ error: 'This asset has been written off' });
    if (store.writeOffs.pending().some((w) => w.barcode === asset.barcode)) return res.status(409).json({ error: 'A write-off is already awaiting approval' });
    const wo = store.transaction(() => {
      const created = { id: `WO-${store.writeOffs.count() + 1}`, barcode: req.params.barcode, recommendedBy: req.user.id, status: 'PENDING' };
      store.writeOffs.put(created);
      audit.append({ actor: req.user.username, action: 'WRITE_OFF_RECOMMENDED', target: created.barcode });
      return created;
    });
    return res.status(201).json(wo);
  });

  app.get('/api/write-offs', requireRole(...EDITORS), (req, res) => {
    const nameOf = new Map(store.users.all().map((u) => [u.id, u.name || u.username]));
    return res.json(store.writeOffs.pending().map((w) => ({
      ...w, recommendedByName: nameOf.get(w.recommendedBy) || w.recommendedBy, model: (store.assets.get(w.barcode) || {}).model, canApprove: canApproveWriteOff(w, req.user),
    })));
  });

  app.post('/api/write-offs/:id/approve', requireRole(ROLES.ADMIN), (req, res) => {
    const wo = store.writeOffs.get(req.params.id);
    if (!wo) return res.status(404).json({ error: 'Not found' });
    if (wo.status !== 'PENDING') return res.status(409).json({ error: 'This write-off has already been decided' });
    if (!canApproveWriteOff(wo, req.user)) return res.status(403).json({ error: 'Approver must differ from recommender' });
    wo.status = 'APPROVED';
    const asset = store.assets.get(wo.barcode);
    asset.status = 'WRITTEN_OFF';
    store.transaction(() => {
      store.writeOffs.put(wo);
      store.assets.put(asset);
      audit.append({ actor: req.user.username, action: 'WRITE_OFF_APPROVED', target: wo.barcode });
    });
    return res.json(wo);
  });

  // ---------------- M5 Triage Advisor (FR-09) — advisory only ----------------
  app.post('/api/triage/suggest', requireRole(...EDITORS), (req, res) => {
    const description = cleanText((req.body || {}).description, 500);
    if (description.length < 5) return res.status(400).json({ error: 'Describe the fault first' });
    return res.json(suggest(triageIndex, description, 3));
  });

  // ---------------- M6 Audit (FR-10) ----------------
  app.get('/api/audit', requireRole(ROLES.ADMIN), (req, res) => {
    const { limit, offset } = pageParams(req.query);
    const end = Math.max(audit.entries.length - offset, 0);
    const list = audit.entries.slice(Math.max(end - limit, 0), end)
      .map(({ seq, at, actor, action, target, hash, prevHash }) => ({ seq, at, actor, action, target, hash, prevHash }));
    res.set('X-Total-Count', String(audit.entries.length));
    return res.json(list.reverse());
  });
  // Optional ?seq=&hash= compares the chain with a head anchor saved earlier (detects truncation).
  app.get('/api/audit/verify', requireRole(ROLES.ADMIN), (req, res) => {
    const { seq, hash } = req.query;
    const anchor = seq && hash ? { seq: Number(seq), hash: String(hash) } : undefined;
    return res.json(audit.verify(anchor));
  });
  app.get('/api/audit/head', requireRole(ROLES.ADMIN), (req, res) => res.json(audit.head()));

  // ---------------- Synthetic demo data (never real mission records) ----------------
  // Loaded only into an empty store, so restarting a demo does not duplicate records.
  if (store.assets.count() === 0) {
    assets.forEach((a) => addAsset(a, 'system (demo seed)'));
    requests.forEach((r) => {
      const created = addRequest(r, r.loggedBy || 'system (demo seed)');
      if (created.status === 201) (r.moves || []).forEach((to) => moveRequest(created.body, to, r.loggedBy || 'system (demo seed)'));
    });
  }

  app.locals.audit = audit;
  app.locals.store = store;
  return app;
}

module.exports = { createApp, finishApp, pageParams, FAULT_CLASSES, PRIORITIES };
