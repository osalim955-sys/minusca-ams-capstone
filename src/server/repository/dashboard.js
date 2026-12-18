'use strict';
// Dashboard figures (FR-08) shared by both stores: open requests by priority, requests by
// status, median turnaround (logged -> first resolved) and pending write-offs.

const STATUSES = ['OPEN', 'IN_PROGRESS', 'AWAITING_PARTS', 'RESOLVED', 'CLOSED'];
const PRIORITY_KEYS = ['HIGH', 'MEDIUM', 'LOW'];
const DONE = new Set(['RESOLVED', 'CLOSED']);

function median(sorted) {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(value * 10) / 10;
}

// rows: [{ status, priority, count }]; medianHours: median turnaround or null; resolvedCount: requests timed
function buildDashboard({ rows, medianHours, resolvedCount, assets, pendingWriteOffs }) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const openByPriority = Object.fromEntries(PRIORITY_KEYS.map((p) => [p, 0]));
  rows.forEach(({ status, priority, count }) => {
    byStatus[status] = (byStatus[status] || 0) + count;
    if (!DONE.has(status)) openByPriority[priority] = (openByPriority[priority] || 0) + count;
  });
  return {
    assets,
    pendingWriteOffs,
    openByPriority,
    byStatus,
    medianTurnaroundHours: medianHours === null ? null : Math.round(medianHours * 10) / 10,
    resolvedCount,
  };
}

const hoursBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 3600000;

module.exports = { buildDashboard, hoursBetween, median, STATUSES };
