'use strict';
// M3 Fault Logging & Service Requests — lifecycle rules and numbering (FR-04, FR-05, FR-06)

const TRANSITIONS = Object.freeze({
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['AWAITING_PARTS', 'RESOLVED'],
  AWAITING_PARTS: ['IN_PROGRESS'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
});

// Only the table's own keys count: names such as "constructor" or "__proto__"
// are inherited from Object.prototype and must be refused, not looked up.
function canTransition(from, to) {
  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);
}

// Service-request numbers are issued from a per-year counter and never reused,
// even after a deletion (fixes the duplicate-number defect in the interim tool).
class SrCounter {
  // initial: [[year, last]] loaded from the database; onNext: persists each number issued.
  constructor(initial = [], onNext) {
    this.lastByYear = new Map(initial);
    this.onNext = onNext;
  }

  next(year = new Date().getFullYear()) {
    const n = (this.lastByYear.get(year) || 0) + 1;
    if (this.onNext) this.onNext(year, n);
    this.lastByYear.set(year, n);
    return `SR-${year}-${String(n).padStart(5, '0')}`;
  }
}

// Segregation of duties: the person who recommends a write-off cannot approve it.
function canApproveWriteOff(request, approver) {
  return approver.role === 'ADMIN' && request.recommendedBy !== approver.id;
}

module.exports = { TRANSITIONS, canTransition, SrCounter, canApproveWriteOff };
