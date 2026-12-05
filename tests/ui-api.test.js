'use strict';
// API checks for the Unit 4 screens: search (FR-03), allowed next statuses (FR-05),
// advisory triage (FR-09), audit visibility (FR-10) and demo-account policy (NFR-05).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const { createApp } = require('../src/server/app');
const { validateNewPassword } = require('../src/server/middleware/auth');

const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'synthetic', 'demo-seed.json'), 'utf8'));

async function withServer(fn) {
  const server = createApp(seed).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

async function call(base, method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

const login = async (base, username) => {
  const user = seed.users.find((u) => u.username === username);
  return (await call(base, 'POST', '/api/auth/login', { username, password: user.password })).body.token;
};

test('FR-03: assets are listed and searched, and barcodes stay unique', async () => {
  await withServer(async (base) => {
    const tech = await login(base, 'tech.demo');
    const all = await call(base, 'GET', '/api/assets', null, tech);
    assert.strictEqual(all.body.length, seed.assets.length);
    const printers = await call(base, 'GET', '/api/assets?q=laserjet', null, tech);
    assert.ok(printers.body.length >= 2 && printers.body.every((a) => /laserjet/i.test(a.model)));
    const dup = await call(base, 'POST', '/api/assets', { barcode: 'DEMO-LT-0101', model: 'Copy' }, tech);
    assert.strictEqual(dup.status, 409);
  });
});

test('FR-05: service requests expose only the allowed next statuses', async () => {
  await withServer(async (base) => {
    const tech = await login(base, 'tech.demo');
    const created = await call(base, 'POST', '/api/srs', { barcode: 'DEMO-DT-0201', description: 'Computer restarts in a loop' }, tech);
    assert.strictEqual(created.status, 201);
    assert.deepStrictEqual(created.body.allowedNext, ['IN_PROGRESS']);
    const illegal = await call(base, 'PATCH', `/api/srs/${created.body.number}/status`, { to: 'CLOSED' }, tech);
    assert.strictEqual(illegal.status, 409);
    const moved = await call(base, 'PATCH', `/api/srs/${created.body.number}/status`, { to: 'IN_PROGRESS' }, tech);
    assert.deepStrictEqual(moved.body.allowedNext, ['AWAITING_PARTS', 'RESOLVED']);
  });
});

test('FR-09: triage endpoint is advisory and returns three similar cases', async () => {
  await withServer(async (base) => {
    const tech = await login(base, 'tech.demo');
    const res = await call(base, 'POST', '/api/triage/suggest', { description: 'Imprimante: bourrage papier, paper jam' }, tech);
    assert.strictEqual(res.body.advisory, true);
    assert.strictEqual(res.body.suggestedFaultClass, 'PRINTER');
    assert.strictEqual(res.body.similarCases.length, 3);
  });
});

test('FR-10: changes are audited and only Administrators can read the log', async () => {
  await withServer(async (base) => {
    const tech = await login(base, 'tech.demo');
    await call(base, 'POST', '/api/assets', { barcode: 'DEMO-LT-0199', model: 'Dell Latitude 7440' }, tech);
    assert.strictEqual((await call(base, 'GET', '/api/audit', null, tech)).status, 403);
    const admin = await login(base, 'admin.demo');
    const log = await call(base, 'GET', '/api/audit', null, admin);
    assert.ok(log.body.some((e) => e.action === 'ASSET_CREATED' && e.target === 'DEMO-LT-0199'));
    assert.strictEqual((await call(base, 'GET', '/api/audit/verify', null, admin)).body.valid, true);
  });
});

test('NFR-05: demo accounts meet the password policy and viewers cannot edit', async () => {
  seed.users.forEach((u) => assert.strictEqual(validateNewPassword(u.password), null));
  await withServer(async (base) => {
    const viewer = await login(base, 'viewer.demo');
    assert.strictEqual((await call(base, 'GET', '/api/srs', null, viewer)).status, 200);
    const res = await call(base, 'POST', '/api/srs', { barcode: 'DEMO-DT-0201', description: 'Should be refused' }, viewer);
    assert.strictEqual(res.status, 403);
  });
});
