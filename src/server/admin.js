'use strict';
// Account administration from the server console (deployment and FR-02 break-glass).
//   node server/admin.js create <username> "<Full name>"   create an Administrator
//   node server/admin.js reset <username>                  set a new password and unlock
// The password is typed at a hidden prompt (or piped on stdin) and must meet NFR-05.
// Stop the AMS service first: only one process may write the audit chain at a time.
const crypto = require('crypto');
const readline = require('readline');
const { loadConfig } = require('./config');
const { openSqliteStore } = require('./repository/sqliteStore');
const { AuditLog } = require('./modules/audit/auditLog');
const { hashPassword, validateNewPassword } = require('./middleware/auth');

function setAccount(store, { action, username, name, password }) {
  if (!['create', 'reset'].includes(action)) throw new Error('Use "create" or "reset".');
  if (!username) throw new Error('Give a username.');
  const problem = validateNewPassword(password);
  if (problem) throw new Error(problem);
  const existing = store.users.get(username);
  if (action === 'create' && existing) throw new Error(`User ${username} already exists; use "reset".`);
  if (action === 'reset' && !existing) throw new Error(`No user called ${username}.`);
  const audit = new AuditLog({ entries: store.audit.all(), onAppend: (e) => store.audit.insert(e) });
  store.transaction(() => {
    const base = existing || { id: `u-${crypto.randomUUID()}`, username, name: name || username, role: 'ADMIN' };
    store.users.put({ ...base, hash: hashPassword(password), failedAttempts: 0, lockedUntil: null, mustChange: false });
    audit.append({ actor: 'server console', action: action === 'create' ? 'ADMIN_CREATED' : 'PASSWORD_RESET', target: username });
  });
  return action === 'create' ? `Administrator ${username} created.` : `Password for ${username} reset; account unlocked.`;
}

function askHidden(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      let data = '';
      process.stdin.on('data', (chunk) => { data += chunk; });
      process.stdin.on('end', () => resolve(data.trim()));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = () => {}; // eslint-disable-line no-underscore-dangle -- hide the typed password
    process.stdout.write(question);
    rl.question('', (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

/* istanbul ignore next -- interactive console entry point */
if (require.main === module) {
  const [action, username, name] = process.argv.slice(2);
  askHidden('New password (at least 15 characters): ').then((password) => {
    const store = openSqliteStore(loadConfig().dbPath);
    try {
      console.log(setAccount(store, { action, username, name, password }));
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exitCode = 1;
    } finally {
      store.close();
    }
  });
}

module.exports = { setAccount };
