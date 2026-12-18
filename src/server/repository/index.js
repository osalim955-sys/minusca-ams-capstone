'use strict';
// Chooses the storage layer from configuration: a database file -> SQLite, ":memory:" -> in-memory.
const { createMemoryStore } = require('./memoryStore');
const { openSqliteStore } = require('./sqliteStore');

function openStore(dbPath) {
  return dbPath === ':memory:' ? createMemoryStore() : openSqliteStore(dbPath);
}

module.exports = { openStore, createMemoryStore, openSqliteStore };
