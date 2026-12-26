"""Unit 7: scripted acceptance tests, one per functional requirement (FR-01 to FR-12).
They use the screens in a real browser, as workshop staff would, on a synthetic database of
20,000 assets and 50,000 requests. Not part of `npm test`, because it needs Python and Chrome:
    pip install playwright
    python tests/acceptance/acceptance.py --src src --port 18200 [--shots folder]
This checks the acceptance criteria in the SRS. It does not replace the usability test with
workshop staff (NFR-02), which only people can carry out.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright, expect

ap = argparse.ArgumentParser()
ap.add_argument('--src', required=True); ap.add_argument('--port', type=int, default=18200)
ap.add_argument('--shots'); ap.add_argument('--chrome', default=os.environ.get('CHROME'))
A = ap.parse_args()
SRC = os.path.abspath(A.src); HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', '..', 'data', 'synthetic'); SEED = os.path.join(DATA, 'demo-seed.json')
PW = {u['username']: u['password'] for u in json.load(open(SEED, encoding='utf8'))['users']}
TMP = tempfile.mkdtemp(prefix='ams-at-'); DB = os.path.join(TMP, 'ams.db'); BASE = f'http://127.0.0.1:{A.port}'
ENV = {**os.environ, 'PORT': str(A.port), 'NODE_ENV': 'test', 'AMS_DB_PATH': DB, 'AMS_BACKUP_DIR': os.path.join(TMP, 'backups'), 'AMS_SEED_FILE': SEED}
expect.set_options(timeout=4000)

def node(*args, env=ENV): return subprocess.run(['node', *args], cwd=SRC, env=env, capture_output=True, text=True)
def start(db=DB):
    p = subprocess.Popen(['node', 'server/index.js'], cwd=SRC, env={**ENV, 'AMS_DB_PATH': db}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try: urllib.request.urlopen(BASE + '/api/health'); return p
        except OSError: time.sleep(0.1)
    raise SystemExit('server did not start')
def stop(p): p.terminate(); p.wait()

class Session:
    """One browser window, signed in as one user."""
    def __init__(self, browser, user=None, password=None):
        self.ctx = browser.new_context(viewport={'width': 1280, 'height': 860}, locale='en-GB', timezone_id='Africa/Bangui')
        self.p = self.ctx.new_page(); self.p.set_default_timeout(4000)
        self.p.add_init_script('window.print = () => { window.printed = (window.printed || 0) + 1; }')
        self.p.on('dialog', lambda d: d.accept()); self.p.goto(BASE)
        if user: self.sign_in(user, password or PW[user])
    def sign_in(self, user, password):
        self.p.fill('#username', user); self.p.fill('#password', password); self.p.click('#signin-form button[type=submit]')
    def tab(self, name): self.p.click(f'.tab[data-view={name}]')
    def pick(self, barcode):
        box = self.p.locator('#sr-asset')
        if box.evaluate('n => n.tagName') == 'SELECT': box.select_option(barcode)
        else:
            box.fill(barcode); self.p.locator('#sr-asset-list [role=option]', has_text=barcode).click()
    def shot(self, name, full=False):
        if A.shots: os.makedirs(A.shots, exist_ok=True); self.p.screenshot(path=os.path.join(A.shots, name + '.png'), full_page=full)
    def close(self): self.ctx.close()

FIRST = LAST = ''  # filled below: an asset at the start and one deep inside the 20,000
def at01(b):
    s = Session(b, 'viewer.demo'); expect(s.p.locator('#app')).to_be_visible()
    expect(s.p.locator('.tab[data-view=audit]')).to_be_hidden(); s.tab('requests'); expect(s.p.locator('#sr-form')).to_be_hidden(); s.close()
    s = Session(b, 'admin.demo'); expect(s.p.locator('.tab[data-view=audit]')).to_be_visible(); s.close()
def at02(b):
    a = Session(b, 'admin.demo'); a.tab('users'); a.p.locator('#user-rows tr', has_text='viewer.demo').get_by_role('button').click()
    note = a.p.locator('#temp-password'); expect(note).to_be_visible()
    temp = re.search(r'([A-Z2-9]{4}(?:-[A-Z2-9]{4}){3})', note.inner_text()).group(1)
    v = Session(b, 'viewer.demo', temp); expect(v.p.locator('#change-password')).to_be_visible()
    v.shot('change_password'); v.p.fill('#new-password', 'harvest-violet-canyon-52'); v.p.click('#change-form button[type=submit]')
    expect(v.p.locator('#app')).to_be_visible(); PW['viewer.demo'] = 'harvest-violet-canyon-52'; v.close(); a.close()
def at03(b):
    s = Session(b, 'tech.demo'); s.tab('assets')
    s.p.fill('#a-barcode', 'AT-LT-0001'); s.p.fill('#a-model', 'Dell Latitude 5440'); s.p.fill('#a-section', 'Finance'); s.p.click('#asset-form button[type=submit]')
    expect(s.p.locator('#flash')).to_contain_text('AT-LT-0001'); s.p.fill('#asset-search', 'AT-LT-0001')
    row = s.p.locator('#asset-rows tr', has_text='AT-LT-0001'); expect(s.p.locator('#asset-rows tr')).to_have_count(1)
    row.get_by_role('button', name='Edit').click(); s.p.fill('#a-section', 'Transport'); s.p.click('#asset-form button[type=submit]')
    expect(s.p.locator('#asset-rows tr', has_text='AT-LT-0001')).to_contain_text('Transport'); s.shot('asset_edit'); s.close()
def at04(b):
    s = Session(b, 'tech.demo'); s.tab('requests')
    if s.p.locator('#sr-asset').evaluate('n => n.tagName') == 'INPUT':
        s.p.fill('#sr-asset', LAST[:-1]); expect(s.p.locator('#sr-asset-list [role=option]').first).to_contain_text(LAST[:-1]); s.shot('picker')
    s.pick(LAST); s.p.fill('#sr-desc', 'Laptop will not power on, charging light off'); s.p.click('#triage-btn'); expect(s.p.locator('#triage')).to_be_visible()
    s.p.click('#sr-form button[type=submit]'); expect(s.p.locator('#flash')).to_contain_text(re.compile(r'SR-\d{4}-\d{5}'))
    expect(s.p.locator('#flash')).to_be_in_viewport(); expect(s.p.locator('#sr-list .job').first).to_contain_text(LAST); s.shot('fault_logged'); s.close()
def at05(b):
    s = Session(b, 'tech.demo'); s.tab('requests'); s.pick(FIRST); s.p.fill('#sr-desc', 'Life-cycle test'); s.p.click('#sr-form button[type=submit]')
    job = s.p.locator('#sr-list .job').first; expect(job).to_contain_text('Life-cycle test')
    for step in ['In progress', 'Resolved', 'Closed']:
        job.locator('.job-actions').get_by_role('button', name=step).click(); expect(job.locator('.track .current')).to_have_text(step)
    expect(job.locator('.job-actions .btn-secondary')).to_have_count(0)
    s.p.select_option('#f-status', 'AWAITING_PARTS'); expect(s.p.locator('#sr-list .job').first.locator('.track .current')).to_have_text('Awaiting parts'); s.close()
def at06(b):
    s = Session(b, 'admin.demo'); s.tab('assets'); s.p.fill('#asset-search', 'SYN-PR'); expect(s.p.locator('#asset-rows tr').first).to_contain_text('SYN-PR')
    row = s.p.locator('#asset-rows tr').first; code = row.locator('td').first.inner_text(); row.get_by_role('button', name='Recommend write-off').click()
    expect(s.p.locator('#writeoff-list')).to_contain_text(code); expect(s.p.locator('#writeoff-list button')).to_have_count(0); s.close()
    o = Session(b, 'supervisor.demo'); o.tab('assets'); expect(o.p.locator('#writeoff-list')).to_contain_text(code); o.shot('writeoff')
    o.p.locator('#writeoff-list button').click(); expect(o.p.locator('#flash')).to_contain_text(code); o.close()
def at07(b):
    s = Session(b, 'tech.demo'); s.tab('requests'); job = s.p.locator('#sr-list .job').first
    for copy in (1, 2):
        job.get_by_role('button', name='Print report').click(); expect(s.p.locator('#flash')).to_contain_text(f'copy {copy}')
    assert s.p.evaluate('window.printed') == 2; assert 'PRN-' in s.p.locator('#print-sheet').text_content(); s.close()
def at08(b):
    s = Session(b, 'viewer.demo'); expect(s.p.locator('#d-assets')).to_have_text(re.compile(r'20,0\d\d')); expect(s.p.locator('#d-tat')).to_have_text(re.compile(r'[\d.]+ h')); s.shot('dashboard', True); s.close()
def at09(b):
    s = Session(b, 'tech.demo'); s.tab('requests'); s.p.fill('#sr-desc', 'Imprimante bourrage papier dans le bac'); s.p.click('#triage-btn')
    expect(s.p.locator('#sr-class')).to_have_value('PRINTER'); s.p.select_option('#sr-class', 'HARDWARE'); expect(s.p.locator('#sr-class')).to_have_value('HARDWARE'); s.close()
def at10(b):
    s = Session(b, 'admin.demo'); s.tab('audit'); s.p.click('#verify-btn'); expect(s.p.locator('#verify-result')).to_contain_text('Chain intact'); s.shot('audit'); s.close()
def at11(b):
    global SERVER
    stop(SERVER); r = node('server/import.js', os.path.join(DATA, 'legacy-assets.csv'), os.path.join(DATA, 'legacy-requests.csv'), '--apply'); SERVER = start()
    assert r.returncode == 0, 'no import command'
    s = Session(b, 'tech.demo'); s.tab('assets'); s.p.fill('#asset-search', 'LEG-'); expect(s.p.locator('#asset-rows tr', has_text='SYN-')).to_have_count(0); expect(s.p.locator('#asset-rows tr')).to_have_count(55); s.close()
def at12(b):
    global SERVER
    r = node('server/backup.js'); assert r.returncode == 0, r.stderr[:80]; f = re.search(r'Backup written: (.+)', r.stdout).group(1).strip()
    s = Session(b, 'viewer.demo'); live = s.p.locator('#d-assets').inner_text(); expect(s.p.locator('#d-assets')).not_to_have_text('–'); live = s.p.locator('#d-assets').inner_text(); s.close()
    stop(SERVER); t0 = time.time(); copy = os.path.join(TMP, 'restored.db'); shutil.copy(f, copy); SERVER = start(copy)
    s = Session(b, 'viewer.demo'); expect(s.p.locator('#d-assets')).to_have_text(live); print(f'          restored and in use after {time.time()-t0:.1f} s'); s.close()

CASES = [('AT-01', 'FR-01', 'Each role sees only its own functions', at01), ('AT-02', 'FR-02', 'Administrator resets a password; user must change it', at02),
  ('AT-03', 'FR-03', 'Register, find and correct an asset', at03), ('AT-04', 'FR-04', 'Log a fault against any of 20,000 assets', at04),
  ('AT-05', 'FR-05', 'Move a request to Closed; filter the list', at05), ('AT-06', 'FR-06', 'One person recommends, another approves a write-off', at06),
  ('AT-07', 'FR-07', 'Print a numbered service report twice', at07), ('AT-08', 'FR-08', 'Read the dashboard at full scale', at08),
  ('AT-09', 'FR-09', 'Accept or override a triage suggestion (French)', at09), ('AT-10', 'FR-10', 'Verify the audit chain on screen', at10),
  ('AT-11', 'FR-11', 'Import legacy files and find the records', at11), ('AT-12', 'FR-12', 'Back up, restore and carry on working', at12)]

node('-e', f"const {{buildDatabase}}=require('./bench/benchmark'); buildDatabase({json.dumps(DB)})")
SERVER = start(); version = json.load(urllib.request.urlopen(BASE + '/api/health'))['version']
print(f'AMS {version} - scripted acceptance tests (Chrome; 20,000 assets, 50,000 requests)')
passed = 0
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=A.chrome) if A.chrome else pw.chromium.launch(channel='chrome')
    s = Session(browser); token = s.p.evaluate("async p => (await (await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'tech.demo',password:p})})).json()).token", PW['tech.demo'])
    FIRST, LAST = s.p.evaluate("async t => { const get = async q => (await (await fetch('/api/assets?limit=1&' + q, {headers:{authorization:'Bearer '+t}})).json())[0].barcode; return [await get('offset=0'), await get('q=SYN-LA&offset=5500')]; }", token); s.close()
    for code, req, title, fn in CASES:
        try: fn(browser); passed += 1; print(f'  PASS  {code}  {req}  {title}')
        except Exception as e: print(f'  FAIL  {code}  {req}  {title}\n          {str(e).strip().splitlines()[0][:110]}')
        for c in browser.contexts: c.close()
    browser.close()
stop(SERVER); shutil.rmtree(TMP, ignore_errors=True)
print(f'{passed} of {len(CASES)} passed'); sys.exit(passed != len(CASES))
