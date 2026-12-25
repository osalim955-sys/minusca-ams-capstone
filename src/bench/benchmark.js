'use strict';
// Performance evaluation (Unit 6, NFR-01 and NFR-04): `npm run benchmark` (from src/).
// 1. Builds a SYNTHETIC SQLite database at the NFR-04 scale (20,000 assets, 50,000 requests).
// 2. Starts the real server (server/index.js) on it as a separate process.
// 3. Runs a weighted mix of workshop operations from 10 concurrent clients and records the
//    latency of every request, the throughput, and the server's memory (from /api/metrics).
// Options: --assets N --requests N --concurrency N --seconds N --out file.json
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { performance } = require('perf_hooks');
const { openSqliteStore } = require('../server/repository/sqliteStore');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const ASSETS = Number(arg('assets', 20000));
const REQUESTS = Number(arg('requests', 50000));
const CONCURRENCY = Number(arg('concurrency', 10));
const SECONDS = Number(arg('seconds', 30));
const OUT = arg('out', path.join(process.cwd(), 'bench-results.json'));
const SEED_FILE = path.join(__dirname, '..', '..', 'data', 'synthetic', 'demo-seed.json');
const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
const pw = Object.fromEntries(seed.users.map((u) => [u.username, u.password]));

// Repeatable pseudo-random numbers, so every run builds the same data and the same workload.
function rng(seedValue) {
  let a = seedValue;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(5910);
const pick = (list) => list[Math.floor(rand() * list.length)];

const MODELS = [['Laptop', 'HP EliteBook 840 G8'], ['Laptop', 'Dell Latitude 5440'], ['Laptop', 'Lenovo ThinkPad T14'],
  ['Desktop', 'Dell OptiPlex 7010'], ['Desktop', 'HP EliteDesk 800 G6'], ['Printer', 'HP LaserJet M507'],
  ['Printer', 'HP LaserJet MFP M528'], ['Network', 'Cisco Catalyst 2960'], ['Peripheral', 'Dell P2422H monitor'],
  ['Peripheral', 'APC Back-UPS 1500']];
const SECTIONS = ['Human Resources', 'Finance', 'Supply Chain', 'Engineering', 'Medical', 'Security', 'Transport', 'Mission Support'];
// Fault descriptions by asset category, so each synthetic request is plausible for its asset.
const FAULTS_BY_CATEGORY = {
  Laptop: [['HARDWARE', 'Laptop will not power on, no charging light'], ['HARDWARE', 'Screen flickers and goes black'],
    ['SOFTWARE', 'Outlook keeps asking for the password'], ['SOFTWARE', 'Windows update fails at 30 percent'],
    ['NETWORK', 'No network connection on the docking station'], ['HARDWARE', "Ecran noir au demarrage, le portable ne s'allume pas"]],
  Desktop: [['HARDWARE', 'Computer restarts in a loop'], ['SOFTWARE', 'Windows update fails at 30 percent'],
    ['NETWORK', 'No network connection after moving office']],
  Printer: [['PRINTER', 'Paper jam in tray 2'], ['PRINTER', 'Imprimante bourrage papier'], ['PRINTER', 'Faded print, toner low warning']],
  Network: [['NETWORK', 'Switch port lights off, users offline'], ['NETWORK', 'Intermittent packet loss on uplink']],
  Peripheral: [['PERIPHERAL', 'Monitor shows no signal'], ['PERIPHERAL', 'Monitor flickers when the cable is moved']],
  UPS: [['PERIPHERAL', 'UPS beeps continuously'], ['PERIPHERAL', 'UPS battery fault light on']],
};
const faultKey = (category, model) => (model.includes('UPS') ? 'UPS' : category);
const FAULTS = Object.values(FAULTS_BY_CATEGORY).flat();
const PRIORITY = ['HIGH', 'MEDIUM', 'MEDIUM', 'LOW'];

function buildDatabase(file) {
  const store = openSqliteStore(file);
  const t0 = performance.now();
  const barcodes = [];
  const categoryOf = new Map();
  store.transaction(() => {
    for (let i = 1; i <= ASSETS; i += 1) {
      const [category, model] = pick(MODELS);
      const barcode = `SYN-${category.slice(0, 2).toUpperCase()}-${String(i).padStart(6, '0')}`;
      barcodes.push(barcode);
      categoryOf.set(barcode, faultKey(category, model));
      store.assets.put({ barcode, model, category, section: pick(SECTIONS), status: 'IN_SERVICE' });
    }
    const start = Date.parse('2025-01-06T07:30:00Z');
    const span = Date.parse('2026-12-01T00:00:00Z') - start;
    for (let i = 0; i < REQUESTS; i += 1) {
      const loggedAt = new Date(start + (span * i) / REQUESTS + rand() * 3600000);
      const year = loggedAt.getUTCFullYear();
      const barcode = pick(barcodes);
      const [faultClass, description] = pick(FAULTS_BY_CATEGORY[categoryOf.get(barcode)]);
      const r = rand();
      const status = r < 0.70 ? 'CLOSED' : r < 0.80 ? 'RESOLVED' : r < 0.88 ? 'IN_PROGRESS' : r < 0.93 ? 'AWAITING_PARTS' : 'OPEN';
      const repairHours = Math.exp(Math.log(20) + 0.9 * (rand() + rand() + rand() - 1.5)); // skewed, median near 20 h
      const resolvedAt = ['RESOLVED', 'CLOSED'].includes(status) ? new Date(loggedAt.getTime() + repairHours * 3600000).toISOString() : undefined;
      // A plausible status history, so the data has the shape and size of real records.
      const steps = { OPEN: [], IN_PROGRESS: ['IN_PROGRESS'], AWAITING_PARTS: ['IN_PROGRESS', 'AWAITING_PARTS'],
        RESOLVED: ['IN_PROGRESS', 'RESOLVED'], CLOSED: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'] }[status];
      const end = resolvedAt ? Date.parse(resolvedAt) : loggedAt.getTime() + 4 * 3600000;
      let from = 'OPEN';
      const history = steps.map((to, k) => {
        const at = to === 'RESOLVED' ? resolvedAt
          : new Date(to === 'CLOSED' ? end + 7200000 : loggedAt.getTime() + ((k + 1) / (steps.length + 1)) * (end - loggedAt.getTime())).toISOString();
        const step = { from, to, by: 'tech.demo', at };
        from = to;
        return step;
      });
      store.srs.put({
        number: `SR-${year}-${String(i + 1).padStart(5, '0')}`, barcode, description, faultClass,
        priority: pick(PRIORITY), status, loggedBy: 'tech.demo', loggedAt: loggedAt.toISOString(), resolvedAt, history,
      });
    }
    store.counters.save(2026, REQUESTS + 1);
  });
  const seconds = (performance.now() - t0) / 1000;
  store.close();
  return { seconds, barcodes };
}

function startServer(dbFile) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
      env: { ...process.env, PORT: '0', NODE_ENV: 'test', AMS_DB_PATH: dbFile, AMS_SEED_FILE: SEED_FILE },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => {
      const m = /listening on (http:\/\/[^\s]+)/.exec(String(chunk));
      if (m) resolve({ child, base: m[1], startupMs: performance.now() - t0 });
    });
    child.on('exit', (code) => reject(new Error(`server exited with code ${code}`)));
  });
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-bench-'));
  const dbFile = path.join(dir, 'bench.db');
  console.log(`Building synthetic database: ${ASSETS} assets, ${REQUESTS} service requests ...`);
  const built = buildDatabase(dbFile);
  const { child, base, startupMs } = await startServer(dbFile);

  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  };
  const login = async (u) => (await call('POST', '/api/auth/login', { username: u, password: pw[u] })).data.token;
  const admin = await login('admin.demo');
  const tech = await login('tech.demo');
  const idle = (await call('GET', '/api/metrics', null, admin)).data;

  const openSrs = [];
  const words = ['elitebook', 'latitude', 'laserjet', 'finance', 'optiplex', 'cisco', 'SYN-LA-0012', 'medical'];
  const MIX = [ // [weight, name, operation]
    [15, 'GET /api/dashboard', () => call('GET', '/api/dashboard', null, tech)],
    [20, 'GET /api/srs (page of 50)', () => call('GET', '/api/srs?limit=50', null, tech)],
    [20, 'GET /api/assets?q= (search)', () => call('GET', `/api/assets?q=${encodeURIComponent(pick(words))}&limit=50`, null, tech)],
    [10, 'GET /api/assets/:barcode', () => call('GET', `/api/assets/${pick(built.barcodes)}`, null, tech)],
    [10, 'POST /api/triage/suggest', () => call('POST', '/api/triage/suggest', { description: pick(FAULTS)[1] }, tech)],
    [10, 'POST /api/srs (log fault)', async () => {
      const r = await call('POST', '/api/srs', { barcode: pick(built.barcodes), description: pick(FAULTS)[1], priority: pick(PRIORITY) }, tech);
      if (r.status === 201) openSrs.push(r.data.number);
      return r;
    }],
    [10, 'PATCH /api/srs/:n/status', () => {
      const n = openSrs.shift();
      return n ? call('PATCH', `/api/srs/${n}/status`, { to: 'IN_PROGRESS' }, tech) : call('GET', '/api/me', null, tech);
    }],
    [5, 'POST /api/srs/:n/print', () => call('POST', `/api/srs/SR-2026-${String(REQUESTS - Math.floor(rand() * 500)).padStart(5, '0')}/print`, null, tech)],
  ];
  const total = MIX.reduce((s, [w]) => s + w, 0);
  const choose = () => {
    let r = rand() * total;
    for (const entry of MIX) { r -= entry[0]; if (r <= 0) return entry; }
    return MIX[0];
  };

  // Warm-up, then the measured run.
  for (let i = 0; i < 100; i += 1) await choose()[2]();
  const samples = Object.fromEntries(MIX.map(([, name]) => [name, []]));
  let errors = 0;
  const deadline = performance.now() + SECONDS * 1000;
  const worker = async () => {
    while (performance.now() < deadline) {
      const [, name, op] = choose();
      const t0 = performance.now();
      const r = await op();
      samples[name].push(performance.now() - t0);
      if (r.status >= 400) errors += 1;
    }
  };
  const t0 = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const elapsed = (performance.now() - t0) / 1000;
  const loaded = (await call('GET', '/api/metrics', null, admin)).data;

  const all = Object.values(samples).flat().sort((a, b) => a - b);
  const round = (x) => Math.round(x * 10) / 10;
  const rows = Object.entries(samples).map(([name, list]) => {
    const s = list.sort((a, b) => a - b);
    return { endpoint: name, count: s.length, p50: round(percentile(s, 50)), p95: round(percentile(s, 95)), p99: round(percentile(s, 99)), max: round(s[s.length - 1]) };
  });
  const result = {
    measuredAt: new Date().toISOString(),
    environment: { node: process.version, platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, cpuModel: os.cpus()[0].model, totalMemGB: round(os.totalmem() / 1073741824) },
    dataset: { assets: ASSETS, serviceRequests: REQUESTS, buildSeconds: round(built.seconds), dbSizeMB: round(fs.statSync(dbFile).size / 1048576) },
    run: { concurrency: CONCURRENCY, seconds: round(elapsed), requests: all.length, errors, throughputPerSec: round(all.length / elapsed), startupMs: Math.round(startupMs) },
    overall: { p50: round(percentile(all, 50)), p95: round(percentile(all, 95)), p99: round(percentile(all, 99)), max: round(all[all.length - 1]), within2s: round((100 * all.filter((x) => x <= 2000).length) / all.length) },
    triageP95: rows.find((r) => r.endpoint.includes('triage')).p95,
    memory: { idleRssMB: idle.rssMB, loadedRssMB: loaded.rssMB, loadedHeapMB: loaded.heapUsedMB },
    endpoints: rows,
  };

  fs.writeFileSync(OUT, JSON.stringify(result, null, 2)); // saved first, whatever happens below
  // Windows refuses to delete a database another process still has open, so wait for the exit.
  child.removeAllListeners('exit');
  await new Promise((resolve) => { child.once('exit', resolve); child.kill('SIGTERM'); });
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (err) {
    console.warn(`Could not remove the temporary folder ${dir}: ${err.message}`);
  }

  console.log(`\nAMS performance evaluation — ${result.environment.node} on ${result.environment.cpuModel} (${result.environment.cpus} CPUs)`);
  console.log(`Dataset: ${ASSETS} assets, ${REQUESTS} requests (${result.dataset.dbSizeMB} MB, built in ${result.dataset.buildSeconds} s); server ready in ${result.run.startupMs} ms`);
  console.log(`Load: ${CONCURRENCY} concurrent clients for ${result.run.seconds} s\n`);
  console.log('Endpoint'.padEnd(32) + 'count'.padStart(7) + 'p50 ms'.padStart(9) + 'p95 ms'.padStart(9) + 'p99 ms'.padStart(9) + 'max ms'.padStart(9));
  rows.forEach((r) => console.log(r.endpoint.padEnd(32) + String(r.count).padStart(7) + String(r.p50).padStart(9) + String(r.p95).padStart(9) + String(r.p99).padStart(9) + String(r.max).padStart(9)));
  console.log('-'.repeat(75));
  console.log('All requests'.padEnd(32) + String(all.length).padStart(7) + String(result.overall.p50).padStart(9) + String(result.overall.p95).padStart(9) + String(result.overall.p99).padStart(9) + String(result.overall.max).padStart(9));
  console.log(`\nThroughput: ${result.run.throughputPerSec} requests/s | errors: ${errors} | within 2 s: ${result.overall.within2s}%`);
  console.log(`Server memory (RSS): ${result.memory.idleRssMB} MB idle -> ${result.memory.loadedRssMB} MB under load (heap ${result.memory.loadedHeapMB} MB)`);
  console.log(`NFR-01 targets: 95% within 2 s -> ${result.overall.p95 <= 2000 ? 'MET' : 'NOT MET'} (p95 ${result.overall.p95} ms); triage within 0.5 s -> ${result.triageP95 <= 500 ? 'MET' : 'NOT MET'} (p95 ${result.triageP95} ms)`);
  console.log(`Results saved to ${OUT}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { buildDatabase };
