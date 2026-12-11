'use strict';
// AMS — Express application (layered: routes -> module services -> repository)
// Unit 4 initial build: an in-memory repository stands in for SQLite; the route and
// module layers do not change when the storage layer is swapped (NFR-04).
const express = require('express');
const crypto = require('crypto');
const { ROLES, hashPassword, verifyPassword, registerFailure, isLocked, requireRole } = require('./middleware/auth');
const { TRANSITIONS, canTransition, SrCounter, canApproveWriteOff } = require('./modules/faults/lifecycle');
const { AuditLog } = require('./modules/audit/auditLog');
const { buildIndex, suggest } = require('./modules/triage/triage');

const FAULT_CLASSES = Object.freeze(['HARDWARE', 'SOFTWARE', 'NETWORK', 'PRINTER', 'PERIPHERAL']);
const PRIORITIES = Object.freeze(['HIGH', 'MEDIUM', 'LOW']);
const BARCODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,23}$/;
const ALL_ROLES = [ROLES.ADMIN, ROLES.TECHNICIAN, ROLES.VIEWER];
const EDITORS = [ROLES.ADMIN, ROLES.TECHNICIAN];

// Input validation (NFR-05): trim, bound the length, reject anything that is not text.
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function createApp({ users = [], assets = [], resolvedCases = [], requests = [] } = {}) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const db = { users: new Map(), sessions: new Map(), assets: new Map(), srs: new Map(), writeOffs: new Map() };
  const audit = new AuditLog();
  const counter = new SrCounter();
  const triageIndex = buildIndex(resolvedCases);
  users.forEach((u) => db.users.set(u.username, { ...u, hash: hashPassword(u.password) }));

  const srView = (sr) => {
    const asset = db.assets.get(sr.barcode);
    return { ...sr, model: asset ? asset.model : null, allowedNext: TRANSITIONS[sr.status] || [] };
  };

  // Security headers (NFR-05)
  app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });

  // Session lookup from bearer token (HttpOnly cookie sessions in the production build)
  app.use((req, res, next) => {
    const token = (req.get('authorization') || '').replace('Bearer ', '');
    req.token = token;
    req.user = db.sessions.get(token) || null;
    next();
  });

  // ---------------- M1 Identity & Access (FR-01, NFR-05) ----------------
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const user = db.users.get(username);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (isLocked(user)) return res.status(423).json({ error: 'Account locked; try later' });
    if (!verifyPassword(String(password), user.hash)) {
      registerFailure(user);
      audit.append({ actor: username, action: 'LOGIN_FAILED', target: username });
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    user.failedAttempts = 0;
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.set(token, { id: user.id, username, role: user.role, name: user.name || username });
    audit.append({ actor: username, action: 'LOGIN', target: username });
    return res.json({ token, role: user.role, username, name: user.name || username });
  });

  app.post('/api/auth/logout', requireRole(...ALL_ROLES), (req, res) => {
    db.sessions.delete(req.token);
    audit.append({ actor: req.user.username, action: 'LOGOUT', target: req.user.username });
    return res.json({ ok: true });
  });

  app.get('/api/me', requireRole(...ALL_ROLES), (req, res) => res.json(req.user));

  // ---------------- M2 Asset Registry (FR-03) ----------------
  const addAsset = (input, actor) => {
    const barcode = cleanText(input.barcode, 24).toUpperCase();
    const model = cleanText(input.model, 80);
    if (!BARCODE_PATTERN.test(barcode) || !model) return { status: 400, body: { error: 'A valid barcode and model are required' } };
    if (db.assets.has(barcode)) return { status: 409, body: { error: 'Barcode already registered' } };
    const asset = {
      barcode,
      model,
      category: cleanText(input.category, 40),
      section: cleanText(input.section, 60),
      status: 'IN_SERVICE',
    };
    db.assets.set(barcode, asset);
    audit.append({ actor, action: 'ASSET_CREATED', target: barcode });
    return { status: 201, body: asset };
  };

  app.post('/api/assets', requireRole(...EDITORS), (req, res) => {
    const result = addAsset(req.body || {}, req.user.username);
    return res.status(result.status).json(result.body);
  });

  app.get('/api/assets', requireRole(...ALL_ROLES), (req, res) => {
    const q = cleanText(req.query.q, 60).toLowerCase();
    const list = [...db.assets.values()].filter(
      (a) => !q || [a.barcode, a.model, a.category, a.section].some((f) => String(f || '').toLowerCase().includes(q)),
    );
    return res.json(list);
  });

  app.get('/api/assets/:barcode', requireRole(...ALL_ROLES), (req, res) => {
    const asset = db.assets.get(req.params.barcode);
    return asset ? res.json(asset) : res.status(404).json({ error: 'Not found' });
  });

  // ---------------- M3 Fault Logging & Service Requests (FR-04, FR-05, FR-06) ----------------
  const addRequest = (input, actor) => {
    const barcode = cleanText(input.barcode, 24).toUpperCase();
    const description = cleanText(input.description, 500);
    if (!db.assets.has(barcode)) return { status: 400, body: { error: 'Unknown asset' } };
    if (description.length < 5) return { status: 400, body: { error: 'Describe the fault (at least 5 characters)' } };
    const faultClass = FAULT_CLASSES.includes(input.faultClass) ? input.faultClass : null;
    const priority = PRIORITIES.includes(input.priority) ? input.priority : 'MEDIUM';
    const sr = {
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
    db.srs.set(sr.number, sr);
    audit.append({ actor, action: 'SR_CREATED', target: sr.number });
    return { status: 201, body: sr };
  };

  const moveRequest = (sr, to, actor) => {
    if (!canTransition(sr.status, to)) return { status: 409, body: { error: `Cannot move from ${sr.status} to ${to}` } };
    sr.history.push({ from: sr.status, to, by: actor, at: new Date().toISOString() });
    sr.status = to;
    audit.append({ actor, action: 'SR_STATUS', target: sr.number, detail: { to } });
    return { status: 200, body: sr };
  };

  app.get('/api/srs', requireRole(...ALL_ROLES), (req, res) => {
    const list = [...db.srs.values()].map(srView).reverse();
    return res.json(list);
  });

  app.post('/api/srs', requireRole(...EDITORS), (req, res) => {
    const result = addRequest(req.body || {}, req.user.username);
    return res.status(result.status).json(result.status === 201 ? srView(result.body) : result.body);
  });

  app.patch('/api/srs/:number/status', requireRole(...EDITORS), (req, res) => {
    const sr = db.srs.get(req.params.number);
    if (!sr) return res.status(404).json({ error: 'Not found' });
    const result = moveRequest(sr, (req.body || {}).to, req.user.username);
    return res.status(result.status).json(result.status === 200 ? srView(result.body) : result.body);
  });

  app.post('/api/assets/:barcode/write-off', requireRole(ROLES.TECHNICIAN, ROLES.ADMIN), (req, res) => {
    if (!db.assets.has(req.params.barcode)) return res.status(404).json({ error: 'Not found' });
    const id = `WO-${db.writeOffs.size + 1}`;
    const wo = { id, barcode: req.params.barcode, recommendedBy: req.user.id, status: 'PENDING' };
    db.writeOffs.set(id, wo);
    audit.append({ actor: req.user.username, action: 'WRITE_OFF_RECOMMENDED', target: wo.barcode });
    return res.status(201).json(wo);
  });

  app.post('/api/write-offs/:id/approve', requireRole(ROLES.ADMIN), (req, res) => {
    const wo = db.writeOffs.get(req.params.id);
    if (!wo) return res.status(404).json({ error: 'Not found' });
    if (!canApproveWriteOff(wo, req.user)) return res.status(403).json({ error: 'Approver must differ from recommender' });
    wo.status = 'APPROVED';
    db.assets.get(wo.barcode).status = 'WRITTEN_OFF';
    audit.append({ actor: req.user.username, action: 'WRITE_OFF_APPROVED', target: wo.barcode });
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
    const list = audit.entries.map(({ seq, at, actor, action, target, hash, prevHash }) => ({ seq, at, actor, action, target, hash, prevHash }));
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
  assets.forEach((a) => addAsset(a, 'system (demo seed)'));
  requests.forEach((r) => {
    const created = addRequest(r, r.loggedBy || 'system (demo seed)');
    if (created.status === 201) (r.moves || []).forEach((to) => moveRequest(created.body, to, r.loggedBy || 'system (demo seed)'));
  });

  app.locals.audit = audit;
  return app;
}

module.exports = { createApp, FAULT_CLASSES, PRIORITIES };
