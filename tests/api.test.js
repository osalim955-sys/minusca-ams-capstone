'use strict';
// API-level checks for role enforcement (FR-01) and segregation of duties (FR-06)
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/server/app');

const USERS = [
  { id: 'u1', username: 'admin1', password: 'river-cedar-lantern-41', role: 'ADMIN' },
  { id: 'u2', username: 'admin2', password: 'falcon-mango-summit-63', role: 'ADMIN' },
  { id: 'u3', username: 'tech1', password: 'copper-harbor-meadow-27', role: 'TECHNICIAN' },
  { id: 'u4', username: 'viewer1', password: 'amber-delta-willow-58', role: 'VIEWER' },
];

async function withServer(fn) {
  const server = createApp({ users: USERS }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

async function call(base, method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

async function login(base, username, password) {
  return (await call(base, 'POST', '/api/auth/login', { username, password })).body.token;
}

test('FR-01: unauthenticated and under-privileged requests are refused', async () => {
  await withServer(async (base) => {
    assert.strictEqual((await call(base, 'POST', '/api/assets', { barcode: 'B1', model: 'HP 400' })).status, 401);
    const viewer = await login(base, 'viewer1', 'amber-delta-willow-58');
    assert.strictEqual((await call(base, 'POST', '/api/assets', { barcode: 'B1', model: 'HP 400' }, viewer)).status, 403);
  });
});

test('FR-06: technician recommends, a different admin approves', async () => {
  await withServer(async (base) => {
    const tech = await login(base, 'tech1', 'copper-harbor-meadow-27');
    const admin1 = await login(base, 'admin1', 'river-cedar-lantern-41');
    await call(base, 'POST', '/api/assets', { barcode: 'UN-100', model: 'Dell 5420' }, tech);
    const wo = (await call(base, 'POST', '/api/assets/UN-100/write-off', {}, admin1)).body;
    assert.strictEqual((await call(base, 'POST', `/api/write-offs/${wo.id}/approve`, {}, admin1)).status, 403);
    const admin2 = await login(base, 'admin2', 'falcon-mango-summit-63');
    assert.strictEqual((await call(base, 'POST', `/api/write-offs/${wo.id}/approve`, {}, admin2)).status, 200);
    assert.strictEqual((await call(base, 'GET', '/api/audit/verify', null, admin2)).body.valid, true);
  });
});
