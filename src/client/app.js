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
    tabAssets: 'Assets',
    tabRequests: 'Service requests',
    tabAudit: 'Audit log',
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
    tabAssets: 'Actifs',
    tabRequests: 'Demandes de service',
    tabAudit: "Journal d'audit",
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
    },
  },
};

const TRACK = ['OPEN', 'IN_PROGRESS', 'AWAITING_PARTS', 'RESOLVED', 'CLOSED'];
const state = { token: null, user: null, lang: 'en', view: 'assets', assets: [], srs: [], newBarcode: null };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const t = (key) => I18N[state.lang][key];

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
  return { ok: res.ok, status: res.status, data };
}

function flash(message, isError = false) {
  const box = $('#flash');
  const translated = (I18N[state.lang].errors || {})[message];
  box.textContent = translated || message;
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
  if (state.user) {
    $('#who-role').textContent = t('roles')[state.user.role];
    render();
  }
}

function fillSelect(select, keys, labels, withBlank = false) {
  const current = select.value;
  select.replaceChildren(
    ...(withBlank ? [el('option', { value: '', text: t('unclassified') })] : []),
    ...keys.map((k) => el('option', { value: k, text: labels[k] })),
  );
  select.value = current || (withBlank ? '' : 'MEDIUM');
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
  $('#password').value = '';
  await enterApp();
}

function signOutLocal() {
  state.token = null;
  state.user = null;
  store.clear();
  store.set('ams.lang', state.lang);
  $('#flash').hidden = true;
  state.newBarcode = null;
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
  show('assets');
}

// ---------------- Views ----------------
function show(view) {
  state.view = view;
  $('#flash').hidden = true;
  $$('.tab').forEach((b) => (b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
  if (view === 'audit') loadAudit();
  render();
}

async function loadData() {
  const [assets, srs] = await Promise.all([
    api('GET', `/api/assets?q=${encodeURIComponent($('#asset-search').value)}`),
    api('GET', '/api/srs'),
  ]);
  if (assets.ok) state.assets = assets.data;
  if (srs.ok) state.srs = srs.data;
}

function render() {
  renderAssets();
  renderRequests();
}

// ---------------- M2 Asset Registry ----------------
function renderAssets() {
  const rows = state.assets.map((a) => el('tr', { class: a.barcode === state.newBarcode ? 'is-new' : '' }, [
    el('td', { class: 'code', text: a.barcode }),
    el('td', { text: a.model }),
    el('td', { text: a.category || '' }),
    el('td', { text: a.section || '' }),
    el('td', { text: t('statuses')[a.status] || a.status }),
  ]));
  $('#asset-rows').replaceChildren(...rows);
  $('#asset-empty').hidden = rows.length > 0;
  const select = $('#sr-asset');
  const current = select.value;
  select.replaceChildren(...state.assets.map((a) => el('option', { value: a.barcode, text: `${a.barcode} – ${a.model}` })));
  if (current) select.value = current;
}

async function registerAsset(event) {
  event.preventDefault();
  const form = event.target;
  const body = Object.fromEntries(new FormData(form));
  if (!body.barcode.trim() || !body.model.trim()) return flash(t('needFields'), true);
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
  const reached = new Set([...sr.history.map((h) => h.from), sr.status]);
  return el('ol', { class: 'track', 'aria-label': t('status') }, TRACK.map((s) => {
    let cls = '';
    if (s === sr.status) cls = s === 'AWAITING_PARTS' ? 'current paused' : 'current';
    else if (reached.has(s) && TRACK.indexOf(s) < TRACK.indexOf(sr.status)) cls = 'done';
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
      last ? el('p', { class: 'job-history', text: `${t('statuses')[last.from]} → ${t('statuses')[last.to]} · ${last.by} · ${new Date(last.at).toLocaleString(state.lang)}` }) : null,
    ]);
  });
  $('#sr-list').replaceChildren(...items);
  $('#sr-empty').hidden = items.length > 0;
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
  if (body.description.trim().length < 5) return flash(t('needDesc'), true);
  const res = await api('POST', '/api/srs', body);
  if (!res.ok) return flash(res.data.error, true);
  $('#sr-desc').value = '';
  $('#sr-class').value = '';
  $('#sr-priority').value = 'MEDIUM';
  $('#triage').hidden = true;
  await loadData();
  render();
  return flash(t('srSaved')(res.data.number));
}

async function moveRequest(number, to) {
  const res = await api('PATCH', `/api/srs/${encodeURIComponent(number)}/status`, { to });
  if (!res.ok) return flash(res.data.error, true);
  await loadData();
  render();
  return flash(t('srMoved')(number, t('statuses')[to]));
}

// ---------------- M6 Audit ----------------
async function loadAudit() {
  const res = await api('GET', '/api/audit');
  if (!res.ok) return;
  $('#audit-rows').replaceChildren(...res.data.map((e) => el('tr', {}, [
    el('td', { text: String(e.seq) }),
    el('td', { text: new Date(e.at).toLocaleString(state.lang) }),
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
    if (me.ok) {
      state.user = me.data;
      await enterApp();
      return;
    }
  }
  $('#username').focus();
});
