'use strict';
// Demo launcher: starts the AMS with SYNTHETIC demo data (data/synthetic/demo-seed.json).
// Never point this at real mission records. `npm start` runs the system without demo data.
const path = require('path');
const fs = require('fs');
const express = require('express');
const { createApp } = require('./app');
const { brandingRoute } = require('./branding');
const { validateNewPassword } = require('./middleware/auth');

const seedPath = path.join(__dirname, '..', '..', 'data', 'synthetic', 'demo-seed.json');
const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

// Demo accounts must still satisfy the password policy (NFR-05).
seed.users.forEach((u) => {
  const problem = validateNewPassword(u.password);
  if (problem) throw new Error(`Demo user ${u.username}: ${problem}`);
});

const app = createApp(seed);
const clientDir = path.join(__dirname, '..', 'client');
app.get('/api/branding', brandingRoute(clientDir));
app.use(express.static(clientDir));

const port = Number(process.env.PORT) || 8080;
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => {
  console.log(`AMS demo (synthetic data) listening on http://${host}:${port}`);
  console.log('Demo accounts: admin.demo | tech.demo | viewer.demo  (passwords in data/synthetic/README.md)');
});
