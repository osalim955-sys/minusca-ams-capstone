'use strict';
// Entry point. In production the app runs behind the workshop's HTTPS reverse proxy.
const path = require('path');
const express = require('express');
const { createApp } = require('./app');

const app = createApp();
app.use(express.static(path.join(__dirname, '..', 'client')));

const port = Number(process.env.PORT) || 8080;
app.listen(port, '127.0.0.1', () => {
  console.log(`AMS listening on http://127.0.0.1:${port}`);
});
