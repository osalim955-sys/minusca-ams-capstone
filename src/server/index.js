'use strict';
// Entry point (Unit 6). Reads the configuration, opens the database, starts the web server
// and closes the database cleanly when the service is stopped (for example `docker stop`).
// In production the app runs behind the workshop's HTTPS reverse proxy.
const path = require('path');
const fs = require('fs');
const express = require('express');
const { loadConfig } = require('./config');
const { openStore } = require('./repository');
const { createApp, finishApp } = require('./app');
const { brandingRoute } = require('./branding');
const { validateNewPassword } = require('./middleware/auth');

function readSeed(file) {
  if (!file) return {};
  const seed = JSON.parse(fs.readFileSync(file, 'utf8'));
  // Demo accounts must still satisfy the password policy (NFR-05).
  (seed.users || []).forEach((u) => {
    const problem = validateNewPassword(u.password);
    if (problem) throw new Error(`Seed user ${u.username}: ${problem}`);
  });
  return seed;
}

function start(env = process.env) {
  const config = loadConfig(env);
  const store = openStore(config.dbPath);
  const app = createApp({ ...readSeed(config.seedFile), store, sessionHours: config.sessionHours, version: config.version });
  const clientDir = path.join(__dirname, '..', 'client');
  app.get('/api/branding', brandingRoute(clientDir));
  app.use(express.static(clientDir));
  finishApp(app);

  const server = app.listen(config.port, config.host, () => {
    console.log(`AMS ${config.version} (${config.nodeEnv}) listening on http://${config.host}:${server.address().port}`);
    console.log(`Storage: ${store.kind}${store.file ? ` (${store.file})` : ''}${config.seedFile ? ' | synthetic demo data loaded' : ''}`);
  });
  const stop = () => server.close(() => { store.close(); process.exit(0); });
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  return { server, store, config };
}

if (require.main === module) start();

module.exports = { start, readSeed };
