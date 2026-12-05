'use strict';
// Entry point. In production the app runs behind the workshop's HTTPS reverse proxy.
const path = require('path');
const express = require('express');
const { createApp } = require('./app');
const { brandingRoute } = require('./branding');

const app = createApp();
const clientDir = path.join(__dirname, '..', 'client');
app.get('/api/branding', brandingRoute(clientDir));
app.use(express.static(clientDir));

const port = Number(process.env.PORT) || 8080;
app.listen(port, '127.0.0.1', () => {
  console.log(`AMS listening on http://127.0.0.1:${port}`);
});
