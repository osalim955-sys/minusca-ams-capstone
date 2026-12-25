'use strict';
// AMS browser client. Talks only to the REST API; every rule is enforced on the server.
// Text is always written with textContent (never innerHTML), so stored input cannot run as
// script — the cross-site scripting defect found in the interim tool cannot recur.

const I18N = {
  en: {
    demoStrip: 'Demo environment – synthetic data only',
    unit: 'FTS ICT Workshop, Logbase',
    unitShort: 'FTS ICT Workshop',
    appName: 'Asset Management and Service Reporting',
    username: 'Username',
    password: 'Password',
    signIn: 'Sign in',
    signOut: 'Sign out',
    language: 'Language',
    tabDashboard: 'Dashboard',
    tabAssets: 'Assets',
    tabRequests: 'Service requests',
    tabAudit: 'Audit log',
    pickAsset: 'Type a barcode, model or section',
    pickFirst: 'Choose an asset from the list first.',
    moreMatches: (n) => `${n} more: type more letters to narrow the list`,
    allOption: 'All',
    showing: (n, total) => `Showing the newest ${n} of ${total}`,
    noMatches: 'No service requests match these filters.',
    edit: 'Edit',
    editTitle: (b) => `Edit ${b}`,
    saveChanges: 'Save changes',
    cancel: 'Cancel',
    assetUpdated: (b) => `Asset ${b} updated.`,
    writeOff: 'Recommend write-off',
    confirmWriteOff: (b) => `Recommend ${b} for write-off? A different Administrator must approve it.`,
    writeOffSent: (b) => `Write-off of ${b} is awaiting approval.`,
    approve: 'Approve write-off',
    writeOffApproved: (b) => `Write-off of ${b} approved.`,
    recommendedBy: (n) => `recommended by ${n}`,
    ownRecommendation: 'You recommended this: another Administrator must approve it.',
    tabUsers: 'Users',
    fullName: 'Full name',
    role: 'Role',
    addUser: 'Add a user',
    resetPassword: 'Reset password',
    confirmReset: (u) => `Reset the password of ${u}? Their open sessions will end.`,
    tempPassword: (u, p) => `Temporary password for ${u}: ${p}  It is shown only once. Give it to the user in person.`,
    userLocked: 'Locked',
    userMustChange: 'Must change password',
    userActive: 'Active',
    changeTitle: 'Choose a new password',
    changeHint: 'Your temporary password works only once. Choose at least 15 characters; a few random words are easy to remember.',
    newPassword: 'New password',
    dashTitle: 'Workshop dashboard',
    openHigh: 'Open – high priority',
    openMedium: 'Open – medium priority',
    openLow: 'Open – low priority',
    awaitingParts: 'Awaiting parts',
    medianTurnaround: 'Median turnaround',
    turnaroundNote: (n) => `Logged to resolved, ${n} resolved requests`,
    hoursShort: (h) => (h === null ? '–' : `${h} h`),
    pendingWriteOffs: 'Write-offs awaiting approval',
    assetsRegistered: 'Assets registered',
    byStatus: 'Requests by status',
    updatedAt: (d) => `Updated ${d}`,
    printBtn: 'Print report',
    printed: (no, c) => `Report ${no} (copy ${c}) sent to the printer and recorded.`,
    reportTitle: 'ICT Service Report',
    reportNo: 'Report no.',
    copyNo: 'Copy',
    srNumber: 'Service request',
    assetDetails: 'Asset',
    faultDetails: 'Fault',
    historyTitle: 'Status history',
    from: 'From',
    to: 'To',
    by: 'By',
    loggedOn: 'Logged on',
    printedBy: 'Printed by',
    technicianSign: 'Technician (name and signature)',
    supervisorSign: 'Supervisor (name and signature)',
    receivedSign: 'Received by client (name and signature)',
    printFooter: 'Every printed copy is numbered and recorded in the tamper-evident audit log.',
    noHistory: 'No status changes yet.',
    assetsTitle: 'Asset register',
    searchAssets: 'Search barcode, model, section',
    barcode: 'Barcode',
    model: 'Model',
    category: 'Category',
    section: 'Section',
    status: 'Status',
    noAssets: 'No assets match your search.',
    registerAsset: 'Register an asset',
    registerBtn: 'Register asset',
    catLaptop: 'Laptop',
    catDesktop: 'Desktop',
    catPrinter: 'Printer',
    catNetwork: 'Network',
    catPeripheral: 'Peripheral',
    readOnlyTitle: 'Read-only access',
    readOnlyBody: 'Your role can view records but not change them.',
    requestsTitle: 'Service requests',
    logFault: 'Log a fault',
    asset: 'Asset',
    faultDesc: 'What is wrong?',
    suggestBtn: 'Suggest a fault class',
    advisory: 'Advisory suggestion: you decide',
    similarCases: 'Most similar resolved cases',
    faultClass: 'Fault class',
    priority: 'Priority',
    priorityIs: (p) => `Priority: ${p}`,
    logBtn: 'Log fault',
    noRequests: 'No service requests yet. Log the first fault on the left.',
    auditTitle: 'Audit log',
    verifyBtn: 'Verify the chain',
    when: 'When',
    who: 'Who',
    action: 'Action',
    record: 'Record',
    hash: 'Hash (links to previous entry)',
    moveTo: 'Move to:',
    noMoves: 'Closed – no further changes.',
    loggedBy: 'Logged by',
    unclassified: 'Not classified',
    suggestion: (c, p) => `Suggested: ${c}, priority ${p}. The fields below are pre-filled; change them if you disagree.`,
    noSuggestion: 'No similar cases found. Choose the fault class yourself.',
    match: 'match',
    assetSaved: (b) => `Asset ${b} registered.`,
    srSaved: (n) => `Service request ${n} logged.`,
    srMoved: (n, s) => `${n} moved to ${s}.`,
    chainOk: (n) => `Chain intact: all ${n} entries link to the one before.`,
    chainBad: (n) => `Chain broken at entry ${n}: a record was altered.`,
    signInFailed: 'Username or password is incorrect.',
    locked: 'This account is locked after five failed attempts. Try again in 15 minutes.',
    needFields: 'Enter the barcode and model.',
    needDesc: 'Describe the fault first (at least 5 characters).',
    roles: { ADMIN: 'Administrator', TECHNICIAN: 'Technician', VIEWER: 'Viewer' },
    statuses: { OPEN: 'Open', IN_PROGRESS: 'In progress', AWAITING_PARTS: 'Awaiting parts', RESOLVED: 'Resolved', CLOSED: 'Closed', IN_SERVICE: 'In service', WRITTEN_OFF: 'Written off' },
    classes: { HARDWARE: 'Hardware', SOFTWARE: 'Software', NETWORK: 'Network', PRINTER: 'Printer', PERIPHERAL: 'Peripheral' },
    priorities: { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' },
  },
  fr: {
    demoStrip: 'Environnement de démonstration – données fictives uniquement',
    unit: 'Atelier TIC FTS, Logbase',
    unitShort: 'Atelier TIC FTS',
    appName: 'Gestion des actifs et rapports de service',
    username: "Nom d'utilisateur",
    password: 'Mot de passe',
    signIn: 'Se connecter',
    signOut: 'Se déconnecter',
    language: 'Langue',
    tabDashboard: 'Tableau de bord',
    tabAssets: 'Actifs',
    tabRequests: 'Demandes de service',
    tabAudit: "Journal d'audit",
    pickAsset: 'Saisissez un code-barres, un modèle ou une section',
    pickFirst: "Choisissez d'abord un actif dans la liste.",
    moreMatches: (n) => `${n} autres : saisissez plus de lettres pour préciser`,
    allOption: 'Tous',
    showing: (n, total) => `Les ${n} plus récentes sur ${total}`,
    noMatches: 'Aucune demande ne correspond à ces filtres.',
    edit: 'Modifier',
    editTitle: (b) => `Modifier ${b}`,
    saveChanges: 'Enregistrer',
    cancel: 'Annuler',
    assetUpdated: (b) => `Actif ${b} mis à jour.`,
    writeOff: 'Proposer la réforme',
    confirmWriteOff: (b) => `Proposer la réforme de ${b} ? Un autre administrateur doit l'approuver.`,
    writeOffSent: (b) => `La réforme de ${b} attend une approbation.`,
    approve: 'Approuver la réforme',
    writeOffApproved: (b) => `Réforme de ${b} approuvée.`,
    recommendedBy: (n) => `proposée par ${n}`,
    ownRecommendation: 'Vous avez fait cette proposition : un autre administrateur doit approuver.',
    tabUsers: 'Utilisateurs',
    fullName: 'Nom complet',
    role: 'Rôle',
    addUser: 'Ajouter un utilisateur',
    resetPassword: 'Réinitialiser le mot de passe',
    confirmReset: (u) => `Réinitialiser le mot de passe de ${u} ? Ses sessions ouvertes seront fermées.`,
    tempPassword: (u, p) => `Mot de passe temporaire de ${u} : ${p}  Il n'est affiché qu'une fois. Remettez-le en personne.`,
    userLocked: 'Verrouillé',
    userMustChange: 'Doit changer le mot de passe',
    userActive: 'Actif',
    changeTitle: 'Choisissez un nouveau mot de passe',
    changeHint: 'Votre mot de passe temporaire ne sert qu’une fois. Choisissez au moins 15 caractères ; quelques mots au hasard sont faciles à retenir.',
    newPassword: 'Nouveau mot de passe',
    dashTitle: "Tableau de bord de l'atelier",
    openHigh: 'Ouvertes – priorité haute',
    openMedium: 'Ouvertes – priorité moyenne',
    openLow: 'Ouvertes – priorité basse',
    awaitingParts: 'En attente de pièces',
    medianTurnaround: 'Délai médian de traitement',
    turnaroundNote: (n) => `De la saisie à la résolution, ${n} demandes résolues`,
    hoursShort: (h) => (h === null ? '–' : `${h} h`),
    pendingWriteOffs: 'Réformes en attente d’approbation',
    assetsRegistered: 'Actifs enregistrés',
    byStatus: 'Demandes par statut',
    updatedAt: (d) => `Mis à jour ${d}`,
    printBtn: 'Imprimer le rapport',
    printed: (no, c) => `Rapport ${no} (copie ${c}) envoyé à l'imprimante et enregistré.`,
    reportTitle: 'Rapport de service TIC',
    reportNo: 'Rapport n°',
    copyNo: 'Copie',
    srNumber: 'Demande de service',
    assetDetails: 'Actif',
    faultDetails: 'Panne',
    historyTitle: 'Historique des statuts',
    from: 'De',
    to: 'À',
    by: 'Par',
    loggedOn: 'Saisie le',
    printedBy: 'Imprimé par',
    technicianSign: 'Technicien (nom et signature)',
    supervisorSign: 'Superviseur (nom et signature)',
    receivedSign: 'Reçu par le client (nom et signature)',
    printFooter: "Chaque copie imprimée est numérotée et enregistrée dans le journal d'audit infalsifiable.",
    noHistory: 'Aucun changement de statut.',
    assetsTitle: 'Registre des actifs',
    searchAssets: 'Rechercher code-barres, modèle, section',
    barcode: 'Code-barres',
    model: 'Modèle',
    category: 'Catégorie',
    section: 'Section',
    status: 'Statut',
    noAssets: 'Aucun actif ne correspond à votre recherche.',
    registerAsset: 'Enregistrer un actif',
    registerBtn: "Enregistrer l'actif",
    catLaptop: 'Ordinateur portable',
    catDesktop: 'Ordinateur de bureau',
    catPrinter: 'Imprimante',
    catNetwork: 'Réseau',
    catPeripheral: 'Périphérique',
    readOnlyTitle: 'Accès en lecture seule',
    readOnlyBody: 'Votre rôle permet de consulter les dossiers, pas de les modifier.',
    requestsTitle: 'Demandes de service',
    logFault: 'Signaler une panne',
    asset: 'Actif',
    faultDesc: 'Quel est le problème ?',
    suggestBtn: 'Suggérer une catégorie',
    advisory: 'Suggestion indicative : vous décidez',
    similarCases: 'Cas résolus les plus proches',
    faultClass: 'Type de panne',
    priority: 'Priorité',
    priorityIs: (p) => `Priorité : ${p}`,
    logBtn: 'Signaler la panne',
    noRequests: 'Aucune demande. Signalez la première panne à gauche.',
    auditTitle: "Journal d'audit",
    verifyBtn: 'Vérifier la chaîne',
    when: 'Date',
    who: 'Qui',
    action: 'Action',
    record: 'Dossier',
    hash: "Empreinte (liée à l'entrée précédente)",
    moveTo: 'Passer à :',
    noMoves: 'Clôturée – aucune autre modification.',
    loggedBy: 'Signalée par',
    unclassified: 'Non classée',
    suggestion: (c, p) => `Suggestion : ${c}, priorité ${p}. Les champs ci-dessous sont préremplis ; modifiez-les si nécessaire.`,
    noSuggestion: 'Aucun cas similaire. Choisissez vous-même le type de panne.',
    match: 'similarité',
    assetSaved: (b) => `Actif ${b} enregistré.`,
    srSaved: (n) => `Demande ${n} enregistrée.`,
    srMoved: (n, s) => `${n} passée à : ${s}.`,
    chainOk: (n) => `Chaîne intacte : les ${n} entrées sont liées à la précédente.`,
    chainBad: (n) => `Chaîne rompue à l'entrée ${n} : un dossier a été modifié.`,
    signInFailed: "Nom d'utilisateur ou mot de passe incorrect.",
    locked: 'Compte verrouillé après cinq échecs. Réessayez dans 15 minutes.',
    needFields: 'Saisissez le code-barres et le modèle.',
    needDesc: "Décrivez d'abord la panne (5 caractères au moins).",
    roles: { ADMIN: 'Administrateur', TECHNICIAN: 'Technicien', VIEWER: 'Lecteur' },
    statuses: { OPEN: 'Ouverte', IN_PROGRESS: 'En cours', AWAITING_PARTS: 'En attente de pièces', RESOLVED: 'Résolue', CLOSED: 'Clôturée', IN_SERVICE: 'En service', WRITTEN_OFF: 'Réformé' },
    classes: { HARDWARE: 'Matériel', SOFTWARE: 'Logiciel', NETWORK: 'Réseau', PRINTER: 'Imprimante', PERIPHERAL: 'Périphérique' },
    priorities: { HIGH: 'Haute', MEDIUM: 'Moyenne', LOW: 'Basse' },
    errors: {
      'Barcode already registered': 'Ce code-barres est déjà enregistré.',
      'A valid barcode and model are required': 'Un code-barres valide et un modèle sont requis.',
      'Unknown asset': 'Actif inconnu.',
      'Not permitted for your role': "Action non autorisée pour votre rôle.",
      'Describe the fault first': "Décrivez d'abord la panne.",
      'This asset has been written off': 'Cet actif a été réformé.',
      'A write-off is already awaiting approval': 'Une réforme attend déjà une approbation.',
      'Username already exists': "Ce nom d'utilisateur existe déjà.",
      'A valid username, full name and role are required': "Un nom d'utilisateur valide, un nom complet et un rôle sont requis.",
      'Password must be at least 15 characters.': 'Le mot de passe doit contenir au moins 15 caractères.',
      'Choose a password you have not just used': "Choisissez un mot de passe différent de l'actuel.",
    },
  },
};

const TRACK = ['OPEN', 'IN_PROGRESS', 'AWAITING_PARTS', 'RESOLVED', 'CLOSED'];
const state = { token: null, user: null, lang: 'en', view: 'dashboard', dashboard: null, assets: [], srs: [], srTotal: 0, newBarcode: null, editing: null, pendingPassword: null };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const t = (key) => I18N[state.lang][key];
const locale = () => (state.lang === 'en' ? 'en-GB' : 'fr-FR'); // day-first dates in both languages
const message = (text) => (I18N[state.lang].errors || {})[text] || text;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  });
  [].concat(children).forEach((c) => c && node.append(c));
  return node;
}

// Session storage can be unavailable (private mode); the app still works for the visit.
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  clear() { try { sessionStorage.clear(); } catch (e) { /* ignore */ } },
};

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', ...(state.token ? { authorization: `Bearer ${state.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/auth/login') signOutLocal();
  return { ok: res.ok, status: res.status, data, total: Number(res.headers.get('x-total-count')) };
}

function flash(text, isError = false) {
  const box = $('#flash');
  box.textContent = message(text);
  box.classList.toggle('is-error', isError);
  box.hidden = false;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => { box.hidden = true; }, 6000);
}

// ---------------- Language (NFR-02: English and French labels) ----------------
function applyLanguage() {
  document.documentElement.lang = state.lang;
  $$('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  $$('[data-i18n-placeholder]').forEach((n) => { n.placeholder = t(n.dataset.i18nPlaceholder); });
  $$('.lang-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  fillSelect($('#sr-class'), Object.keys(t('classes')), t('classes'), true);
  fillSelect($('#sr-priority'), Object.keys(t('priorities')), t('priorities'));
  fillSelect($('#f-status'), TRACK, t('statuses'), true, 'allOption');
  fillSelect($('#f-priority'), Object.keys(t('priorities')), t('priorities'), true, 'allOption');
  fillSelect($('#u-role'), ['TECHNICIAN', 'VIEWER', 'ADMIN'], t('roles'), false, '', 'TECHNICIAN');
  if (state.editing) startEdit(state.editing);
  if (state.user) {
    $('#who-role').textContent = t('roles')[state.user.role];
    render();
  }
}

function fillSelect(select, keys, labels, withBlank = false, blankKey = 'unclassified', fallback = 'MEDIUM') {
  const current = select.value;
  select.replaceChildren(
    ...(withBlank ? [el('option', { value: '', text: t(blankKey) })] : []),
    ...keys.map((k) => el('option', { value: k, text: labels[k] })),
  );
  select.value = current || (withBlank ? '' : fallback);
}

// ---------------- M1 sign in / out ----------------
async function signIn(event) {
  event.preventDefault();
  const err = $('#signin-error');
  err.hidden = true;
  const res = await api('POST', '/api/auth/login', { username: $('#username').value.trim(), password: $('#password').value });
  if (!res.ok) {
    err.textContent = res.status === 423 ? t('locked') : t('signInFailed');
    err.hidden = false;
    return;
  }
  state.token = res.data.token;
  state.user = { username: res.data.username, role: res.data.role, name: res.data.name };
  store.set('ams.token', state.token);
  if (res.data.mustChangePassword) {
    state.pendingPassword = $('#password').value;
    $('#password').value = '';
    $('#signin').hidden = true;
    $('#change-password').hidden = false;
    $('#new-password').focus();
    return;
  }
  $('#password').value = '';
  await enterApp();
}

// First sign-in with a temporary password: nothing else works until it is changed (FR-02).
async function changePassword(event) {
  event.preventDefault();
  const err = $('#change-error');
  const res = await api('POST', '/api/me/password', { currentPassword: state.pendingPassword, newPassword: $('#new-password').value });
  err.hidden = res.ok;
  if (!res.ok) { err.textContent = message(res.data.error); return; }
  state.pendingPassword = null;
  $('#new-password').value = '';
  $('#change-password').hidden = true;
  await enterApp();
}

function signOutLocal() {
  state.token = null;
  state.user = null;
  store.clear();
  store.set('ams.lang', state.lang);
  $('#flash').hidden = true;
  state.newBarcode = null;
  state.pendingPassword = null;
  $('#temp-password').hidden = true;
  $('#change-password').hidden = true;
  $('#app').hidden = true;
  $('#signin').hidden = false;
  $('#username').focus();
}

async function signOut() {
  await api('POST', '/api/auth/logout');
  signOutLocal();
}

async function enterApp() {
  const isAdmin = state.user.role === 'ADMIN';
  const isViewer = state.user.role === 'VIEWER';
  $('#who-name').textContent = state.user.name;
  $('#who-role').textContent = t('roles')[state.user.role];
  // The UI hides what a role cannot do; the server still refuses it (defence in depth).
  $$('[data-admin-only]').forEach((n) => { n.hidden = !isAdmin; });
  $$('[data-editor-only]').forEach((n) => { n.hidden = isViewer; });
  $$('[data-viewer-only]').forEach((n) => { n.hidden = !isViewer; });
  $('#signin').hidden = true;
  $('#app').hidden = false;
  await loadData();
  show('dashboard');
}

// ---------------- Views ----------------
function show(view) {
  state.view = view;
  $('#flash').hidden = true;
  $$('.tab').forEach((b) => (b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
  if (view === 'audit') loadAudit();
  if (view === 'users') loadUsers();
  if (view === 'assets') loadWriteOffs();
  $('#temp-password').hidden = true;
  if (view === 'dashboard') loadDashboard();
  render();
}

async function loadData() {
  const [assets, srs] = await Promise.all([
    api('GET', `/api/assets?q=${encodeURIComponent($('#asset-search').value)}`),
    api('GET', `/api/srs?status=${$('#f-status').value}&priority=${$('#f-priority').value}`),
  ]);
  if (assets.ok) state.assets = assets.data;
  if (srs.ok) { state.srs = srs.data; state.srTotal = srs.total; }
}

function render() {
  renderAssets();
  renderRequests();
  renderDashboard();
}

// ---------------- M2 Asset Registry ----------------
function renderAssets() {
  const canEdit = state.user && state.user.role !== 'VIEWER';
  const rows = state.assets.map((a) => el('tr', { class: a.barcode === state.newBarcode ? 'is-new' : '' }, [
    el('td', { class: 'code', text: a.barcode }),
    el('td', { text: a.model }),
    el('td', { text: a.category || '' }),
    el('td', { text: a.section || '' }),
    el('td', { text: t('statuses')[a.status] || a.status }),
    canEdit ? el('td', { class: 'row-actions' }, a.status === 'WRITTEN_OFF' ? [] : [
      el('button', { type: 'button', class: 'link-btn', text: t('edit'), onclick: () => startEdit(a) }),
      el('button', { type: 'button', class: 'link-btn', text: t('writeOff'), onclick: () => recommendWriteOff(a.barcode) }),
    ]) : null,
  ]));
  $('#asset-rows').replaceChildren(...rows);
  $('#asset-empty').hidden = rows.length > 0;
}

// Asset picker for "Log a fault" (fixes U1): it searches the whole register on the server as
// the user types, so any of 20,000 assets can be found. A barcode scanner types the full code
// and presses Enter, which selects the exact match.
const picker = { items: [], active: -1, timer: null, chosen: null };

function closePicker() {
  $('#sr-asset-list').hidden = true;
  $('#sr-asset').setAttribute('aria-expanded', 'false');
  $('#sr-asset').removeAttribute('aria-activedescendant');
  picker.active = -1;
}

function chooseAsset(asset) {
  picker.chosen = asset;
  $('#sr-asset').value = asset ? asset.barcode : '';
  $('#sr-asset-picked').textContent = asset ? [asset.model, asset.section].filter(Boolean).join(' · ') : '';
  $('#sr-asset-picked').hidden = !asset;
  closePicker();
}

function paintPicker(total) {
  const list = $('#sr-asset-list');
  list.replaceChildren(...picker.items.map((a, i) => el('li', {
    id: `pick-${i}`, role: 'option', 'aria-selected': String(i === picker.active), class: i === picker.active ? 'is-active' : '', onmousedown: (e) => { e.preventDefault(); chooseAsset(a); },
  }, [el('strong', { text: a.barcode }), el('span', { text: [a.model, a.section].filter(Boolean).join(' · ') })])));
  if (total > picker.items.length) list.append(el('li', { class: 'picker-more', role: 'presentation', text: t('moreMatches')((total - picker.items.length).toLocaleString(locale())) }));
  if (picker.items.length === 0) list.append(el('li', { class: 'picker-more', role: 'presentation', text: t('noAssets') }));
  list.hidden = false;
  $('#sr-asset').setAttribute('aria-expanded', 'true');
  if (picker.active >= 0) $('#sr-asset').setAttribute('aria-activedescendant', `pick-${picker.active}`);
}

async function searchPicker() {
  const text = $('#sr-asset').value.trim();
  const res = await api('GET', `/api/assets?q=${encodeURIComponent(text)}&limit=8`);
  if (!res.ok || text !== $('#sr-asset').value.trim()) return; // a newer search has started
  picker.items = res.data.filter((a) => a.status !== 'WRITTEN_OFF');
  picker.active = -1;
  picker.total = res.total;
  paintPicker(res.total);
}

async function pickerKey(event) {
  if (event.key === 'Escape') { closePicker(); return; }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (picker.items.length === 0) return;
    picker.active = (picker.active + (event.key === 'ArrowDown' ? 1 : -1) + picker.items.length) % picker.items.length;
    paintPicker(picker.total);
  } else if (event.key === 'Enter' && !picker.chosen) {
    event.preventDefault();
    const typed = $('#sr-asset').value.trim().toUpperCase();
    if (picker.active >= 0) { chooseAsset(picker.items[picker.active]); return; }
    clearTimeout(picker.timer);
    const res = await api('GET', `/api/assets/${encodeURIComponent(typed)}`);
    if (res.ok) chooseAsset(res.data); else searchPicker();
  }
}

function startEdit(asset) {
  const form = $('#asset-form');
  state.editing = asset;
  ['barcode', 'model', 'category', 'section'].forEach((f) => { form.elements[f].value = asset ? asset[f] || '' : ''; });
  if (!asset) form.elements.category.value = 'Laptop';
  form.elements.barcode.readOnly = Boolean(asset);
  $('#asset-form-title').textContent = asset ? t('editTitle')(asset.barcode) : t('registerAsset');
  $('#asset-submit').textContent = asset ? t('saveChanges') : t('registerBtn');
  $('#asset-cancel').hidden = !asset;
  if (asset) form.elements.model.focus();
}

// ---------------- Write-offs with two different people (FR-06) ----------------
async function recommendWriteOff(barcode) {
  if (!window.confirm(t('confirmWriteOff')(barcode))) return;
  const res = await api('POST', `/api/assets/${encodeURIComponent(barcode)}/write-off`);
  await loadWriteOffs();
  flash(res.ok ? t('writeOffSent')(barcode) : res.data.error, !res.ok);
}

async function approveWriteOff(w) {
  const res = await api('POST', `/api/write-offs/${encodeURIComponent(w.id)}/approve`);
  await Promise.all([loadData(), loadWriteOffs()]);
  render();
  flash(res.ok ? t('writeOffApproved')(w.barcode) : res.data.error, !res.ok);
}

async function loadWriteOffs() {
  if (state.user.role === 'VIEWER') { $('#writeoffs').hidden = true; return; }
  const res = await api('GET', '/api/write-offs');
  if (!res.ok) return;
  $('#writeoffs').hidden = res.data.length === 0;
  $('#writeoff-list').replaceChildren(...res.data.map((w) => el('li', {}, [
    el('span', { text: `${w.barcode} · ${w.model} – ${t('recommendedBy')(w.recommendedByName)}` }),
    w.canApprove ? el('button', { type: 'button', class: 'btn btn-secondary', text: t('approve'), onclick: () => approveWriteOff(w) })
      : state.user.role === 'ADMIN' ? el('span', { class: 'hint', text: t('ownRecommendation') }) : null,
  ])));
}

// ---------------- M1 Users (FR-01, FR-02) ----------------
async function loadUsers() {
  const res = await api('GET', '/api/users');
  if (!res.ok) return;
  $('#user-rows').replaceChildren(...res.data.map((u) => el('tr', {}, [
    el('td', { class: 'code', text: u.username }), el('td', { text: u.name || '' }), el('td', { text: t('roles')[u.role] }),
    el('td', { text: u.locked ? t('userLocked') : u.mustChange ? t('userMustChange') : t('userActive') }),
    el('td', {}, u.username === state.user.username ? [] : [el('button', { type: 'button', class: 'link-btn', text: t('resetPassword'), onclick: () => resetPassword(u.username) })]),
  ])));
}

function showTemporary(data) {
  $('#temp-password').textContent = t('tempPassword')(data.username, data.temporaryPassword);
  $('#temp-password').hidden = false;
  loadUsers();
}

async function resetPassword(username) {
  if (!window.confirm(t('confirmReset')(username))) return;
  const res = await api('POST', `/api/users/${encodeURIComponent(username)}/reset-password`);
  if (res.ok) showTemporary(res.data); else flash(res.data.error, true);
}

async function addUser(event) {
  event.preventDefault();
  const res = await api('POST', '/api/users', Object.fromEntries(new FormData(event.target)));
  if (!res.ok) { flash(res.data.error, true); return; }
  event.target.reset();
  showTemporary(res.data);
}

async function registerAsset(event) {
  event.preventDefault();
  const form = event.target;
  const body = Object.fromEntries(new FormData(form));
  if (!body.barcode.trim() || !body.model.trim()) return flash(t('needFields'), true);
  if (state.editing) {
    const { barcode } = state.editing;
    const saved = await api('PATCH', `/api/assets/${encodeURIComponent(barcode)}`, body);
    if (!saved.ok) return flash(saved.data.error, true);
    startEdit(null);
    await loadData();
    render();
    return flash(t('assetUpdated')(barcode));
  }
  const res = await api('POST', '/api/assets', body);
  if (!res.ok) return flash(res.data.error, true);
  state.newBarcode = res.data.barcode;
  form.reset();
  $('#asset-search').value = '';
  await loadData();
  render();
  return flash(t('assetSaved')(res.data.barcode));
}

// ---------------- M3 Service requests ----------------
function trackFor(sr) {
  return el('ol', { class: 'track', 'aria-label': t('status') }, TRACK.map((s) => {
    let cls = '';
    if (s === sr.status) cls = s === 'AWAITING_PARTS' ? 'current paused' : 'current';
    else if (TRACK.indexOf(s) < TRACK.indexOf(sr.status)) cls = 'done'; // a skipped step counts as passed (U5)
    return el('li', { class: cls, text: t('statuses')[s], ...(s === sr.status ? { 'aria-current': 'step' } : {}) });
  }));
}

function renderRequests() {
  const canEdit = state.user && state.user.role !== 'VIEWER';
  const items = state.srs.map((sr) => {
    const actions = el('div', { class: 'job-actions' });
    if (sr.allowedNext.length === 0) actions.append(el('span', { class: 'hint', text: t('noMoves') }));
    else if (canEdit) {
      actions.append(el('span', { class: 'hint', text: t('moveTo') }));
      sr.allowedNext.forEach((to) => actions.append(el('button', {
        type: 'button',
        class: 'btn btn-secondary',
        text: t('statuses')[to],
        onclick: () => moveRequest(sr.number, to),
      })));
    }
    actions.append(el('button', {
      type: 'button', class: 'btn btn-quiet-dark', text: t('printBtn'), onclick: () => printReport(sr.number),
    }));
    const last = sr.history[sr.history.length - 1];
    return el('li', { class: `job is-${(sr.priority || 'medium').toLowerCase()}` }, [
      el('div', { class: 'job-top' }, [
        el('span', { class: 'job-number', text: sr.number }),
        el('span', { class: 'job-asset', text: `${sr.barcode} · ${sr.model || ''}` }),
      ]),
      el('p', { class: 'job-desc', text: sr.description }),
      el('div', { class: 'job-meta' }, [
        el('span', { class: 'tag', text: sr.faultClass ? t('classes')[sr.faultClass] : t('unclassified') }),
        el('span', { class: 'tag', text: t('priorityIs')(t('priorities')[sr.priority]) }),
        el('span', { class: 'tag', text: `${t('loggedBy')} ${sr.loggedBy}` }),
      ]),
      trackFor(sr),
      actions,
      last ? el('p', { class: 'job-history', text: `${t('statuses')[last.from]} → ${t('statuses')[last.to]} · ${last.by} · ${new Date(last.at).toLocaleString(locale())}` }) : null,
    ]);
  });
  $('#sr-list').replaceChildren(...items);
  $('#sr-empty').hidden = items.length > 0;
  $('#sr-empty').textContent = $('#f-status').value || $('#f-priority').value ? t('noMatches') : t('noRequests');
  $('#sr-count').textContent = items.length ? t('showing')(items.length.toLocaleString(locale()), state.srTotal.toLocaleString(locale())) : '';
}

async function suggestTriage() {
  const description = $('#sr-desc').value.trim();
  if (description.length < 5) return flash(t('needDesc'), true);
  const res = await api('POST', '/api/triage/suggest', { description });
  if (!res.ok) return flash(res.data.error, true);
  const s = res.data;
  const box = $('#triage');
  if (s.suggestedFaultClass) {
    $('#triage-summary').textContent = t('suggestion')(t('classes')[s.suggestedFaultClass], t('priorities')[s.suggestedPriority]);
    $('#sr-class').value = s.suggestedFaultClass;
    $('#sr-priority').value = s.suggestedPriority;
  } else {
    $('#triage-summary').textContent = t('noSuggestion');
  }
  $('#triage-cases').replaceChildren(...s.similarCases.filter((c) => c.score > 0).map((c) => el('li', {
    text: `${c.sr} – ${t('classes')[c.faultClass]} (${Math.round(c.score * 100)}% ${t('match')})`,
  })));
  box.hidden = false;
  return null;
}

async function logFault(event) {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.target));
  if (!picker.chosen) { $('#sr-asset').focus(); return flash(t('pickFirst'), true); }
  if (body.description.trim().length < 5) return flash(t('needDesc'), true);
  const res = await api('POST', '/api/srs', body);
  if (!res.ok) return flash(res.data.error, true);
  chooseAsset(null);
  $('#sr-desc').value = '';
  $('#sr-class').value = '';
  $('#sr-priority').value = 'MEDIUM';
  $('#triage').hidden = true;
  await loadData();
  render();
  loadDashboard();
  return flash(t('srSaved')(res.data.number));
}

async function moveRequest(number, to) {
  const res = await api('PATCH', `/api/srs/${encodeURIComponent(number)}/status`, { to });
  if (!res.ok) return flash(res.data.error, true);
  await loadData();
  render();
  loadDashboard();
  return flash(t('srMoved')(number, t('statuses')[to]));
}

// ---------------- M4 Reporting: dashboard (FR-08) ----------------
async function loadDashboard() {
  const res = await api('GET', '/api/dashboard');
  if (!res.ok) return;
  state.dashboard = { ...res.data, loadedAt: new Date() };
  renderDashboard();
}

function renderDashboard() {
  const d = state.dashboard;
  if (!d) return;
  const fmt = (n) => Number(n).toLocaleString(locale()); // 20,000 (en) / 20 000 (fr)
  $('#d-high').textContent = fmt(d.openByPriority.HIGH);
  $('#d-medium').textContent = fmt(d.openByPriority.MEDIUM);
  $('#d-low').textContent = fmt(d.openByPriority.LOW);
  $('#d-parts').textContent = fmt(d.byStatus.AWAITING_PARTS);
  $('#d-tat').textContent = t('hoursShort')(d.medianTurnaroundHours);
  $('#d-tat-note').textContent = t('turnaroundNote')(fmt(d.resolvedCount));
  $('#d-wo').textContent = fmt(d.pendingWriteOffs);
  $('#d-assets').textContent = fmt(d.assets);
  $('#dash-updated').textContent = t('updatedAt')(d.loadedAt.toLocaleTimeString(locale()));
  const max = Math.max(1, ...Object.values(d.byStatus));
  $('#d-status').replaceChildren(...TRACK.map((s) => {
    const bar = el('span', { class: `bar-fill status-${s.toLowerCase()}` });
    bar.style.width = `${(d.byStatus[s] / max) * 100}%`; // CSSOM, allowed by the Content-Security-Policy
    return el('li', { class: 'bar-row' }, [
      el('span', { class: 'bar-label', text: t('statuses')[s] }),
      el('span', { class: 'bar-track' }, [bar]),
      el('span', { class: 'bar-value', text: fmt(d.byStatus[s]) }),
    ]);
  }));
}

// ---------------- M4 Reporting: numbered, logged service report (FR-07) ----------------
// The server issues the print number and writes the audit entry before anything is printed.
async function printReport(number) {
  const res = await api('POST', `/api/srs/${encodeURIComponent(number)}/print`);
  if (!res.ok) return flash(res.data.error, true);
  const r = res.data;
  const sr = r.request;
  const a = r.asset || {};
  const field = (label, value) => el('div', { class: 'r-field' }, [el('span', { class: 'r-label', text: label }), el('span', { class: 'r-value', text: value || '–' })]);
  const when = (iso) => new Date(iso).toLocaleString(locale());
  const history = sr.history.length
    ? el('table', { class: 'r-table' }, [
      el('thead', {}, el('tr', {}, [t('from'), t('to'), t('by'), t('when')].map((h) => el('th', { text: h })))),
      el('tbody', {}, sr.history.map((h) => el('tr', {}, [
        el('td', { text: t('statuses')[h.from] }), el('td', { text: t('statuses')[h.to] }), el('td', { text: h.by }), el('td', { text: when(h.at) }),
      ]))),
    ])
    : el('p', { text: t('noHistory') });
  $('#print-sheet').replaceChildren(
    el('header', { class: 'r-head' }, [
      el('div', {}, [el('p', { class: 'r-unit', text: t('unit') }), el('h1', { text: t('reportTitle') })]),
      el('div', { class: 'r-stamp' }, [field(t('reportNo'), r.printNo), field(t('copyNo'), String(r.copy))]),
    ]),
    el('section', { class: 'r-grid' }, [
      field(t('srNumber'), sr.number), field(t('status'), t('statuses')[sr.status]),
      field(t('loggedBy'), sr.loggedBy), field(t('loggedOn'), when(sr.loggedAt)),
    ]),
    el('h2', { text: t('assetDetails') }),
    el('section', { class: 'r-grid' }, [
      field(t('barcode'), a.barcode), field(t('model'), a.model), field(t('category'), a.category), field(t('section'), a.section),
    ]),
    el('h2', { text: t('faultDetails') }),
    el('section', { class: 'r-grid' }, [
      field(t('faultClass'), sr.faultClass ? t('classes')[sr.faultClass] : t('unclassified')),
      field(t('priority'), t('priorities')[sr.priority]),
    ]),
    el('p', { class: 'r-desc', text: sr.description }),
    el('h2', { text: t('historyTitle') }),
    history,
    el('section', { class: 'r-signs' }, [t('technicianSign'), t('supervisorSign'), t('receivedSign')].map((s) => el('div', { class: 'r-sign', text: s }))),
    el('footer', { class: 'r-foot', text: `${t('printedBy')} ${r.printedBy} · ${when(r.printedAt)} · ${r.printNo} · ${t('printFooter')}` }),
  );
  flash(t('printed')(r.printNo, r.copy));
  window.print();
  return null;
}

// ---------------- M6 Audit ----------------
async function loadAudit() {
  const res = await api('GET', '/api/audit');
  if (!res.ok) return;
  $('#audit-rows').replaceChildren(...res.data.map((e) => el('tr', {}, [
    el('td', { text: String(e.seq) }),
    el('td', { text: new Date(e.at).toLocaleString(locale()) }),
    el('td', { text: e.actor }),
    el('td', { class: 'code', text: e.action }),
    el('td', { text: e.target }),
    el('td', { class: 'mono-hash', text: `${e.hash.slice(0, 12)}… ← ${e.prevHash === 'GENESIS' ? 'GENESIS' : `${e.prevHash.slice(0, 12)}…`}` }),
  ])));
}

async function verifyChain() {
  const res = await api('GET', '/api/audit/verify');
  const box = $('#verify-result');
  box.className = `verify ${res.data.valid ? 'ok' : 'bad'}`;
  box.textContent = res.data.valid ? t('chainOk')(res.data.entries) : t('chainBad')(res.data.brokenAt);
  box.hidden = false;
  loadAudit();
}

// ---------------- Branding ----------------
// The mission logo is installed only on the workshop server (src/client/brand/logo.png).
// It is never committed to the public repository; without it the AMS mark is shown.
async function loadBranding() {
  const res = await fetch('/api/branding').then((r) => r.json()).catch(() => ({ logo: false }));
  if (!res.logo) return;
  $$('[data-logo]').forEach((img) => { img.src = 'brand/logo.png'; img.alt = res.alt || ''; img.hidden = false; });
  $$('[data-logo-fallback]').forEach((n) => { n.hidden = true; });
}

// ---------------- Wiring ----------------
let searchTimer;
document.addEventListener('DOMContentLoaded', async () => {
  state.lang = store.get('ams.lang') || 'en';
  $('#signin-form').addEventListener('submit', signIn);
  $('#change-form').addEventListener('submit', changePassword);
  $('#user-form').addEventListener('submit', addUser);
  $('#asset-cancel').addEventListener('click', () => startEdit(null));
  $('#sr-asset').addEventListener('input', () => {
    picker.chosen = null;
    $('#sr-asset-picked').hidden = true;
    clearTimeout(picker.timer);
    picker.timer = setTimeout(searchPicker, 200);
  });
  $('#sr-asset').addEventListener('focus', () => { if (!picker.chosen) searchPicker(); });
  $('#sr-asset').addEventListener('blur', closePicker);
  $('#sr-asset').addEventListener('keydown', pickerKey);
  ['#f-status', '#f-priority'].forEach((f) => $(f).addEventListener('change', async () => { await loadData(); renderRequests(); }));
  $('#signout').addEventListener('click', signOut);
  $('#asset-form').addEventListener('submit', registerAsset);
  $('#sr-form').addEventListener('submit', logFault);
  $('#triage-btn').addEventListener('click', suggestTriage);
  $('#verify-btn').addEventListener('click', verifyChain);
  $('#asset-search').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => { await loadData(); renderAssets(); }, 250);
  });
  $$('.tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
  $$('.lang-btn').forEach((b) => b.addEventListener('click', () => {
    state.lang = b.dataset.lang;
    store.set('ams.lang', state.lang);
    applyLanguage();
  }));
  applyLanguage();
  loadBranding();

  const saved = store.get('ams.token');
  if (saved) {
    state.token = saved;
    const me = await api('GET', '/api/me');
    if (me.ok && !me.data.mustChange) {
      state.user = me.data;
      await enterApp();
      return;
    }
  }
  $('#username').focus();
});
