'use strict';
// Core-logic demonstration (Unit 5): runs each core algorithm on synthetic data and
// prints its output, so the behaviour can be checked by eye. Run: npm run core-demo
const { buildIndex, suggest } = require('./modules/triage/triage');
const { canTransition, SrCounter, canApproveWriteOff } = require('./modules/faults/lifecycle');
const { AuditLog } = require('./modules/audit/auditLog');
const { hashPassword, verifyPassword, registerFailure, isLocked } = require('./middleware/auth');

const line = (title) => console.log(`\n=== ${title} ===`);

line('1. Triage advisor (FR-09): TF-IDF + cosine similarity');
const index = buildIndex([
  { sr: 'SR-2026-00011', description: 'Printer paper jam in tray 2', faultClass: 'PRINTER', priority: 'MEDIUM' },
  { sr: 'SR-2026-00014', description: 'Laptop does not power on, battery dead', faultClass: 'POWER', priority: 'HIGH' },
  { sr: 'SR-2026-00019', description: 'Imprimante bourrage papier dans le bac', faultClass: 'PRINTER', priority: 'MEDIUM' },
  { sr: 'SR-2026-00023', description: 'Outlook asks for password after migration', faultClass: 'SOFTWARE', priority: 'MEDIUM' },
  { sr: 'SR-2026-00027', description: 'Laptop screen flickers when moved', faultClass: 'HARDWARE', priority: 'LOW' },
]);
const query = 'Laptop will not power on, charging light off';
const advice = suggest(index, query);
console.log(`New fault: "${query}"`);
advice.similarCases.forEach((c) => console.log(`  ${c.sr}  ${c.faultClass.padEnd(8)} score ${c.score.toFixed(3)}`));
console.log(`Suggested: ${advice.suggestedFaultClass} / ${advice.suggestedPriority} (advisory: technician confirms)`);

line('2. Service-request lifecycle (FR-04, FR-05, FR-06)');
const counter = new SrCounter();
console.log(`Numbers issued: ${counter.next(2026)}, ${counter.next(2026)}`);
[['OPEN', 'IN_PROGRESS'], ['OPEN', 'CLOSED'], ['CLOSED', 'OPEN']].forEach(([from, to]) => {
  console.log(`  ${from} -> ${to}: ${canTransition(from, to) ? 'allowed' : 'refused'}`);
});
console.log(`Write-off approved by its own recommender: ${canApproveWriteOff({ recommendedBy: 'u1' }, { id: 'u1', role: 'ADMIN' })}`);

line('3. Tamper-evident audit log (FR-10): SHA-256 hash chain');
const log = new AuditLog();
['LOGIN', 'SR_CREATED', 'SR_STATUS'].forEach((action) => log.append({ actor: 'tech.demo', action, target: 'SR-2026-00001' }));
log.entries.forEach((e) => console.log(`  #${e.seq} ${e.action.padEnd(10)} prev ${e.prevHash.slice(0, 10)}  hash ${e.hash.slice(0, 10)}`));
const anchor = log.head();
console.log('Intact chain     ->', JSON.stringify(log.verify(anchor)));
log.entries[1] = { ...log.entries[1], actor: 'intruder' };
console.log('Entry #2 edited  ->', JSON.stringify(log.verify(anchor)));

line('4. Identity and access (FR-01, NFR-05)');
const stored = hashPassword('copper-harbor-meadow-27');
console.log(`Stored as salt:scrypt-digest (${stored.length} characters, no plain text)`);
console.log(`Right password: ${verifyPassword('copper-harbor-meadow-27', stored)} | wrong: ${verifyPassword('copper-harbor-meadow-28', stored)}`);
const user = {};
for (let i = 1; i <= 5; i += 1) {
  registerFailure(user);
  if (i >= 4) console.log(`  failed attempt ${i}: locked = ${isLocked(user)}`);
}
