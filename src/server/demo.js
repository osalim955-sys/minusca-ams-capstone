'use strict';
// Demo launcher: starts the AMS with SYNTHETIC demo data (data/synthetic/demo-seed.json) in an
// in-memory store, so every demo starts fresh. Never point this at real mission records.
// `npm start` runs the system on the SQLite database without demo data.
const path = require('path');

process.env.AMS_SEED_FILE = process.env.AMS_SEED_FILE || path.join(__dirname, '..', '..', 'data', 'synthetic', 'demo-seed.json');
process.env.AMS_DB_PATH = process.env.AMS_DB_PATH || ':memory:';

require('./index').start();
console.log('Demo accounts: admin.demo | tech.demo | viewer.demo  (passwords in data/synthetic/README.md)');
