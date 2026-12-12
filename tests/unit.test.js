'use strict';
// Unit 5: unit tests for the four core modules, run with `npm test` or `npm run coverage` (from src/).
// Each test carries a test-case ID (TC-xx), the requirement it verifies and the technique used:
//   [BB] black-box  - inputs and expected outputs only (equivalence classes, boundary values)
//   [WB] white-box  - written from the code, to reach specific branches and paths
const { describe, it } = require('node:test');
const assert = require('node:assert');
const { tokenize, buildIndex, suggest } = require('../src/server/modules/triage/triage');
const { TRANSITIONS, canTransition, SrCounter, canApproveWriteOff } = require('../src/server/modules/faults/lifecycle');
const { AuditLog } = require('../src/server/modules/audit/auditLog');
const {
  hashPassword, verifyPassword, validateNewPassword, registerFailure, isLocked, requireRole, MIN_PASSWORD_LENGTH,
} = require('../src/server/middleware/auth');

const CASES = [
  { sr: 'SR-1', description: 'Printer paper jam in tray 2', faultClass: 'PRINTER', priority: 'MEDIUM' },
  { sr: 'SR-2', description: 'Laptop does not power on, battery dead', faultClass: 'POWER', priority: 'HIGH' },
  { sr: 'SR-3', description: 'Imprimante bourrage papier', faultClass: 'PRINTER', priority: 'MEDIUM' },
  { sr: 'SR-4', description: 'Outlook asks for password after migration', faultClass: 'SOFTWARE', priority: 'MEDIUM' },
  { sr: 'SR-5', description: 'Laptop screen flickers', faultClass: 'HARDWARE', priority: 'LOW' },
];

describe('M5 Triage advisor: TF-IDF and cosine similarity (FR-09)', () => {
  it('TC-01 [BB] suggests the fault class of the most similar past case', () => {
    const s = suggest(buildIndex(CASES), 'paper jam on the printer');
    assert.strictEqual(s.suggestedFaultClass, 'PRINTER');
    assert.strictEqual(s.similarCases[0].sr, 'SR-1');
  });

  it('TC-02 [BB] is advisory only and returns at most k cases, best first', () => {
    const s = suggest(buildIndex(CASES), 'laptop will not power on', 2);
    assert.strictEqual(s.advisory, true);
    assert.strictEqual(s.similarCases.length, 2);
    assert.ok(s.similarCases[0].score >= s.similarCases[1].score);
    assert.strictEqual(s.suggestedFaultClass, 'POWER');
  });

  it('TC-03 [BB] makes no suggestion when nothing matches (no false advice)', () => {
    const s = suggest(buildIndex(CASES), 'zzz qqq');
    assert.strictEqual(s.suggestedFaultClass, null);
    assert.strictEqual(s.suggestedPriority, null);
  });

  it('TC-04 [BB] boundary: empty history and empty description are handled', () => {
    assert.strictEqual(suggest(buildIndex([]), 'printer jam').suggestedFaultClass, null);
    assert.strictEqual(suggest(buildIndex(CASES), '').suggestedFaultClass, null);
  });

  it('TC-05 [WB] tokenizer lowercases, strips French accents and drops stop words', () => {
    assert.deepStrictEqual(tokenize('Écran DÉFECTUEUX et le clavier'), ['ecran', 'defectueux', 'clavier']);
  });

  it('TC-06 [WB] rare terms weigh more than common ones (IDF branch)', () => {
    // "laptop" appears in two cases, "flickers" in one: the rarer word decides the match.
    const s = suggest(buildIndex(CASES), 'laptop flickers');
    assert.strictEqual(s.similarCases[0].sr, 'SR-5');
  });

  it('TC-07 [WB] similarity scores stay within [0, 1]', () => {
    suggest(buildIndex(CASES), 'printer laptop password').similarCases
      .forEach((c) => assert.ok(c.score >= 0 && c.score <= 1 + 1e-12));
  });
});

describe('M3 Service-request lifecycle (FR-04, FR-05, FR-06)', () => {
  it('TC-08 [BB] every allowed transition in the table is accepted', () => {
    Object.entries(TRANSITIONS).forEach(([from, targets]) => {
      targets.forEach((to) => assert.ok(canTransition(from, to), `${from} -> ${to}`));
    });
  });

  it('TC-09 [BB] skipping stages and reopening a closed request are refused', () => {
    assert.strictEqual(canTransition('OPEN', 'RESOLVED'), false);
    assert.strictEqual(canTransition('CLOSED', 'IN_PROGRESS'), false);
  });

  it('TC-10 [WB] unknown or prototype status names return false instead of crashing', () => {
    ['UNKNOWN', 'constructor', '__proto__', 'toString'].forEach((s) => {
      assert.strictEqual(canTransition(s, 'OPEN'), false);
    });
  });

  it('TC-11 [BB] SR numbers restart each year and keep five digits', () => {
    const c = new SrCounter();
    assert.strictEqual(c.next(2026), 'SR-2026-00001');
    assert.strictEqual(c.next(2026), 'SR-2026-00002');
    assert.strictEqual(c.next(2027), 'SR-2027-00001');
  });

  it('TC-12 [BB] only a different Administrator may approve a write-off', () => {
    const request = { recommendedBy: 'u1' };
    assert.strictEqual(canApproveWriteOff(request, { id: 'u1', role: 'ADMIN' }), false);
    assert.strictEqual(canApproveWriteOff(request, { id: 'u2', role: 'TECHNICIAN' }), false);
    assert.strictEqual(canApproveWriteOff(request, { id: 'u2', role: 'ADMIN' }), true);
  });
});

describe('M6 Tamper-evident audit log: SHA-256 hash chain (FR-10)', () => {
  const sample = () => {
    const log = new AuditLog();
    ['LOGIN', 'ASSET_CREATED', 'SR_CREATED', 'SR_STATUS'].forEach((action, i) => {
      log.append({ actor: 'tech.demo', action, target: `T-${i}` });
    });
    return log;
  };

  it('TC-13 [BB] an untouched log verifies', () => {
    assert.deepStrictEqual(sample().verify(), { valid: true, entries: 4 });
  });

  it('TC-14 [WB] the first entry links to GENESIS and each entry to the previous hash', () => {
    const log = sample();
    assert.strictEqual(log.entries[0].prevHash, 'GENESIS');
    assert.strictEqual(log.entries[2].prevHash, log.entries[1].hash);
  });

  it('TC-15 [WB] editing, or deleting a middle entry, is detected at the right place', () => {
    const edited = sample();
    edited.entries[1] = { ...edited.entries[1], actor: 'intruder' };
    assert.deepStrictEqual(edited.verify(), { valid: false, brokenAt: 2 });
    const deleted = sample();
    deleted.entries.splice(1, 1);
    assert.strictEqual(deleted.verify().valid, false);
  });

  it('TC-16 [WB] deleting the newest entries is detected against a saved head anchor', () => {
    const log = sample();
    const anchor = log.head();
    log.entries.splice(2, 2);
    assert.strictEqual(log.verify(anchor).valid, false);
    assert.strictEqual(log.verify(anchor).reason, 'TRUNCATED');
  });
});

describe('M1 Identity and access (FR-01, FR-02, NFR-05)', () => {
  it('TC-17 [BB] boundary: 14 characters rejected, 15 accepted', () => {
    assert.ok(validateNewPassword('a'.repeat(MIN_PASSWORD_LENGTH - 1)));
    assert.strictEqual(validateNewPassword('a'.repeat(MIN_PASSWORD_LENGTH)), null);
    assert.ok(validateNewPassword('passwordpassword', ['passwordpassword']));
  });

  it('TC-18 [BB] a stored hash accepts the right password and refuses a wrong one', () => {
    const stored = hashPassword('copper-harbor-meadow-27');
    assert.strictEqual(verifyPassword('copper-harbor-meadow-27', stored), true);
    assert.strictEqual(verifyPassword('copper-harbor-meadow-28', stored), false);
  });

  it('TC-19 [WB] a malformed stored hash refuses sign-in instead of throwing', () => {
    ['no-separator', 'abcd:1234', '', null].forEach((bad) => {
      assert.strictEqual(verifyPassword('anything-at-all-1', bad), false);
    });
  });

  it('TC-20 [BB] boundary: four failures do not lock, the fifth locks for 15 minutes', () => {
    const user = {};
    const t0 = Date.UTC(2026, 11, 11, 9, 0, 0);
    for (let i = 0; i < 4; i += 1) registerFailure(user, t0);
    assert.strictEqual(isLocked(user, t0), false);
    registerFailure(user, t0);
    assert.strictEqual(isLocked(user, t0 + 14 * 60 * 1000), true);
    assert.strictEqual(isLocked(user, t0 + 15 * 60 * 1000), false);
  });

  it('TC-21 [WB] role guard: 401 without sign-in, 403 for the wrong role, next() otherwise', () => {
    // Stubbed request and response objects isolate the guard from Express.
    const res = { code: null, status(c) { this.code = c; return this; }, json() { return this; } };
    let passed = false;
    const guard = requireRole('ADMIN');
    guard({}, res, () => {});
    assert.strictEqual(res.code, 401);
    guard({ user: { role: 'VIEWER' } }, res, () => {});
    assert.strictEqual(res.code, 403);
    guard({ user: { role: 'ADMIN' } }, res, () => { passed = true; });
    assert.strictEqual(passed, true);
  });
});
