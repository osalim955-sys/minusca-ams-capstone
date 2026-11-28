'use strict';
// Run with: npm test (from the src folder)
const test = require('node:test');
const assert = require('node:assert');
const { AuditLog } = require('../src/server/modules/audit/auditLog');
const { canTransition, SrCounter, canApproveWriteOff } = require('../src/server/modules/faults/lifecycle');
const { validateNewPassword, registerFailure, isLocked } = require('../src/server/middleware/auth');
const { buildIndex, suggest } = require('../src/server/modules/triage/triage');

test('FR-10: audit chain detects tampering', () => {
  const log = new AuditLog();
  log.append({ actor: 'omar', action: 'LOGIN', target: 'omar' });
  log.append({ actor: 'omar', action: 'SR_CREATED', target: 'SR-2026-00001' });
  assert.deepStrictEqual(log.verify(), { valid: true, entries: 2 });
  log.entries[0] = { ...log.entries[0], actor: 'intruder' };
  assert.strictEqual(log.verify().valid, false);
});

test('FR-05: illegal lifecycle transitions are rejected', () => {
  assert.ok(canTransition('OPEN', 'IN_PROGRESS'));
  assert.ok(!canTransition('OPEN', 'CLOSED'));
  assert.ok(!canTransition('CLOSED', 'OPEN'));
});

test('FR-04: SR numbers are unique and never reused', () => {
  const c = new SrCounter();
  assert.strictEqual(c.next(2026), 'SR-2026-00001');
  assert.strictEqual(c.next(2026), 'SR-2026-00002');
});

test('FR-06: write-off approver must differ from recommender', () => {
  const req = { recommendedBy: 'u1' };
  assert.ok(!canApproveWriteOff(req, { id: 'u1', role: 'ADMIN' }));
  assert.ok(canApproveWriteOff(req, { id: 'u2', role: 'ADMIN' }));
  assert.ok(!canApproveWriteOff(req, { id: 'u3', role: 'TECHNICIAN' }));
});

test('NFR-05: short passwords rejected and lockout after five failures', () => {
  assert.ok(validateNewPassword('short'));
  assert.strictEqual(validateNewPassword('copper-harbor-meadow-27'), null);
  const user = {};
  for (let i = 0; i < 5; i += 1) registerFailure(user);
  assert.ok(isLocked(user));
});

test('FR-09: triage returns advisory suggestions with similar cases', () => {
  const index = buildIndex([
    { sr: 'SR-1', description: 'Printer paper jam in tray 2', faultClass: 'PRINTER', priority: 'MEDIUM' },
    { sr: 'SR-2', description: 'Laptop does not power on, battery dead', faultClass: 'POWER', priority: 'HIGH' },
    { sr: 'SR-3', description: 'Imprimante bourrage papier', faultClass: 'PRINTER', priority: 'MEDIUM' },
  ]);
  const s = suggest(index, 'paper jam on the printer');
  assert.strictEqual(s.advisory, true);
  assert.strictEqual(s.suggestedFaultClass, 'PRINTER');
  assert.strictEqual(s.similarCases.length, 3);
});
