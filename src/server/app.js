'use strict';
// AMS — Express application (layered: routes -> module services -> repository)
// Design-stage scaffold: an in-memory repository stands in for SQLite until Unit 4.
const express = require('express');
const crypto = require('crypto');
const { ROLES, hashPassword, verifyPassword, registerFailure, isLocked, requireRole } = require('./middleware/auth');
const { canTransition, SrCounter, canApproveWriteOff } = require('./modules/faults/lifecycle');
const { AuditLog } = require('./modules/audit/auditLog');

function createApp({ users = [] } = {}) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const db = { users: new Map(), sessions: new Map(), assets: new Map(), srs: new Map(), writeOffs: new Map() };
  const audit = new AuditLog();
  const counter = new SrCounter();
  users.forEach((u) => db.users.set(u.username, { ...u, hash: hashPassword(u.password) }));

  // Security headers (NFR-05)
  app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'");
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  // Session lookup from bearer token (cookie-based sessions in production build)
  app.use((req, res, next) => {
    const token = (req.get('authorization') || '').replace('Bearer ', '');
    req.user = db.sessions.get(token) || null;
    next();
  });

  // M1 Identity & Access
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
    db.sessions.set(token, { id: user.id, username, role: user.role });
    audit.append({ actor: username, action: 'LOGIN', target: username });
    return res.json({ token, role: user.role });
  });

  // M2 Asset Registry
  app.post('/api/assets', requireRole(ROLES.ADMIN, ROLES.TECHNICIAN), (req, res) => {
    const { barcode, model, category, section } = req.body || {};
    if (!barcode || !model) return res.status(400).json({ error: 'barcode and model are required' });
    if (db.assets.has(barcode)) return res.status(409).json({ error: 'Barcode already registered' });
    const asset = { barcode, model, category, section, status: 'IN_SERVICE' };
    db.assets.set(barcode, asset);
    audit.append({ actor: req.user.username, action: 'ASSET_CREATED', target: barcode });
    return res.status(201).json(asset);
  });

  app.get('/api/assets/:barcode', requireRole(ROLES.ADMIN, ROLES.TECHNICIAN, ROLES.VIEWER), (req, res) => {
    const asset = db.assets.get(req.params.barcode);
    return asset ? res.json(asset) : res.status(404).json({ error: 'Not found' });
  });

  // M3 Fault Logging & Service Requests
  app.post('/api/srs', requireRole(ROLES.ADMIN, ROLES.TECHNICIAN), (req, res) => {
    const { barcode, description } = req.body || {};
    if (!db.assets.has(barcode)) return res.status(400).json({ error: 'Unknown asset' });
    const sr = { number: counter.next(), barcode, description, status: 'OPEN', history: [] };
    db.srs.set(sr.number, sr);
    audit.append({ actor: req.user.username, action: 'SR_CREATED', target: sr.number });
    return res.status(201).json(sr);
  });

  app.patch('/api/srs/:number/status', requireRole(ROLES.ADMIN, ROLES.TECHNICIAN), (req, res) => {
    const sr = db.srs.get(req.params.number);
    if (!sr) return res.status(404).json({ error: 'Not found' });
    const { to } = req.body || {};
    if (!canTransition(sr.status, to)) return res.status(409).json({ error: `Cannot move from ${sr.status} to ${to}` });
    sr.history.push({ from: sr.status, to, by: req.user.username, at: new Date().toISOString() });
    sr.status = to;
    audit.append({ actor: req.user.username, action: 'SR_STATUS', target: sr.number, detail: { to } });
    return res.json(sr);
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

  // M6 Audit integrity check
  app.get('/api/audit/verify', requireRole(ROLES.ADMIN), (req, res) => res.json(audit.verify()));

  app.locals.audit = audit;
  return app;
}

module.exports = { createApp };
