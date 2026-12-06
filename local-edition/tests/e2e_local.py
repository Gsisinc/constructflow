"""MYGSIS local edition E2E on FAKE data only.
Runs the real shared gateway (firecode-local/gateway/server.mjs) on test ports with a throwaway data dir,
serves dist-local through local-edition/serve.py, and drives Chrome at 390x844 (mobile-first).
Usage: python3 local-edition/tests/e2e_local.py <out_dir>
"""
import json, os, re, shutil, signal, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
GATEWAY = Path(os.environ.get('GSIS_GATEWAY_DIR', '/workspace/firecode-local/gateway'))
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/mygsis-e2e'); OUT.mkdir(parents=True, exist_ok=True)
SHOTS = OUT / 'shots'; SHOTS.mkdir(exist_ok=True)
STACK = Path('/tmp/mygsis-e2e-stack')
GW_PORT, APP_PORT = 18770, 5190  # 5190 = the origin the gateway allow-lists for MYGSIS
BASE = f'http://127.0.0.1:{APP_PORT}'
ADMIN = {'full_name': 'Test Admin (FAKE)', 'email': 'fake.admin@example.test', 'password': 'fake-pass-1234'}
results = []

def rec(name, ok, detail='', skip=False):
    results.append({'test': name, 'status': 'SKIP' if skip else ('PASS' if ok else 'FAIL'), 'detail': detail})
    print(('SKIP' if skip else 'PASS' if ok else 'FAIL'), name, detail, flush=True)

def wait_http(url, t=20):
    end = time.time() + t
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2); return True
        except Exception:
            time.sleep(0.3)
    return False

procs = {}
def start_gateway():
    env = {**os.environ, 'FIRECODE_ENGINE_DIR': '/workspace/firecode-local/src/lib', 'GSIS_STACK_DIR': str(STACK), 'GSIS_GATEWAY_PORT': str(GW_PORT), 'FIRECODE_PORT': '0', 'OLLAMA_URL': 'http://127.0.0.1:9'}
    procs['gw'] = subprocess.Popen(['node', 'server.mjs'], cwd=GATEWAY, env=env, stdout=open(OUT / 'gateway.log', 'a'), stderr=subprocess.STDOUT)
    assert wait_http(f'http://127.0.0.1:{GW_PORT}/api/v1/health'), 'gateway did not start'

def start_app():
    env = {**os.environ, 'MYGSIS_PORT': str(APP_PORT), 'GSIS_GATEWAY_PORT': str(GW_PORT), 'MYGSIS_DIST': str(REPO / 'dist-local')}
    procs['app'] = subprocess.Popen([sys.executable, str(REPO / 'local-edition' / 'serve.py')], env=env, stdout=open(OUT / 'serve.log', 'a'), stderr=subprocess.STDOUT)
    assert wait_http(BASE + '/__mygsis_local_health'), 'serve.py did not start'

def stop(name):
    p = procs.pop(name, None)
    if p: p.send_signal(signal.SIGTERM); p.wait(10)

def main():
    shutil.rmtree(STACK, ignore_errors=True)
    start_gateway()
    start_app()
    rec('serve.py responds (index + gateway proxy)', wait_http(BASE + '/') and json.load(urllib.request.urlopen(BASE + '/api/v1/health'))['needs_setup'] is True)

    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        hook = lambda js, arg=None: page.evaluate(js, arg)

        # 1 first-run admin
        page.goto(BASE + '/'); page.wait_for_selector('[data-testid=local-setup-form]', timeout=15000)
        page.screenshot(path=str(SHOTS / '01-first-run-setup-390.png'))
        page.fill('input[name=full_name]', ADMIN['full_name']); page.fill('input[name=email]', ADMIN['email'])
        page.fill('input[name=password]', ADMIN['password']); page.fill('input[name=confirm]', ADMIN['password'])
        page.click('button[type=submit]')
        page.wait_for_url(re.compile('Onboarding'), timeout=20000)
        me = hook('() => window.__MYGSIS_LOCAL__.auth.me()')
        rec('first-run admin creation', me['email'] == ADMIN['email'] and me['role'] == 'admin', f"role={me['role']} -> {page.url.replace(BASE,'')}")
        page.wait_for_timeout(1200); page.screenshot(path=str(SHOTS / '02-onboarding-390.png'))

        # 2 onboarding: create organization through the real UI
        try:
            page.get_by_text('Create New Organization').first.click(timeout=8000)
            page.wait_for_timeout(500)
            for ph in ['e.g. Jordan Smith']:
                if page.locator(f'input[placeholder="{ph}"]').count():
                    page.fill(f'input[placeholder="{ph}"]', 'Test Admin (FAKE)')
                    btn = page.get_by_role('button', name=re.compile('Continue|Next', re.I))
                    if btn.count(): btn.first.click(); page.wait_for_timeout(500)
            page.fill('input[placeholder="e.g. Golden State Integrated Systems"]', 'Fake Test Org (TEST DATA)', timeout=8000)
            page.get_by_role('button', name='Create', exact=True).click()
            page.wait_for_selector('input[placeholder="e.g. (555) 123-4567"]', timeout=15000)
            page.fill('input[placeholder="e.g. (555) 123-4567"]', '(555) 010-0000')
            page.screenshot(path=str(SHOTS / '02b-onboarding-profile-390.png'))
            page.get_by_role('button', name=re.compile('Save & continue')).click()
            page.wait_for_function("() => !location.pathname.includes('Onboarding')", timeout=20000)
            me = hook('() => window.__MYGSIS_LOCAL__.auth.me()')
            rec('onboarding: create organization (UI)', bool(me.get('organization_id')), page.url.replace(BASE, ''))
        except Exception as e:
            rec('onboarding: create organization (UI)', False, str(e)[:200])
            hook("() => window.__MYGSIS_LOCAL__.functions.invoke('setupOrganization', {action:'create', org_name:'Fake Test Org (TEST DATA)'})")
            me = hook('() => window.__MYGSIS_LOCAL__.auth.me()')
        org_id = me.get('organization_id')
        page.goto(BASE + '/Dashboard'); page.wait_for_timeout(3000); page.screenshot(path=str(SHOTS / '03-dashboard-390.png'))

        # 3 logout + login
        hook("() => window.__MYGSIS_LOCAL__.gw('/auth/logout', {method:'POST', body:{}})")
        page.goto(BASE + '/Dashboard'); page.wait_for_selector('[data-testid=local-login-form]', timeout=15000)
        page.fill('input[name=email]', ADMIN['email']); page.fill('input[name=password]', 'wrong-password-0')
        page.click('button[type=submit]'); page.wait_for_selector('[data-testid=local-auth-error]')
        bad = page.inner_text('[data-testid=local-auth-error]')
        page.screenshot(path=str(SHOTS / '04-login-390.png'))
        page.fill('input[name=password]', ADMIN['password']); page.click('button[type=submit]')
        page.wait_for_selector('[data-testid=local-login-form]', state='detached', timeout=15000)
        rec('login (wrong password refused, right password accepted)', 'not correct' in bad and hook('() => window.__MYGSIS_LOCAL__.auth.isAuthenticated()'), bad)

        # 4 create a project (FAKE) and see it on the Projects page
        proj = hook("""(org) => window.__MYGSIS_LOCAL__.entities.Project.create({ name: 'TEST Project Alpha (FAKE DATA)', status: 'active',
            organization_id: org, client_name: 'Fake Client LLC', address: '1 Test St, Faketown CA' })""", org_id)
        page.goto(BASE + '/Projects'); page.wait_for_timeout(3500)
        seen = page.get_by_text('TEST Project Alpha (FAKE DATA)').count() > 0
        page.screenshot(path=str(SHOTS / '05-projects-390.png'), full_page=False)
        rec('create a project (shows on /Projects)', bool(proj.get('id')) and seen, f"id={proj.get('id')} visible={seen}")

        # 5 estimate with line items (BidOpportunity -> BidEstimate, the entity pair the estimate editor uses)
        est = hook("""async (org) => { const c = window.__MYGSIS_LOCAL__;
            const bid = await c.entities.BidOpportunity.create({ title: 'TEST Bid (FAKE DATA)', organization_id: org, status: 'active' });
            const e = await c.entities.BidEstimate.create({ bid_opportunity_id: bid.id, organization_id: org, title: 'TEST Estimate (FAKE)', status: 'draft',
              line_items: [ { description: 'FAKE smoke detector', quantity: 3, unit_cost: 10, source: 'ASSUMED' },
                            { description: 'FAKE horn strobe', quantity: 2, unit_cost: 20, source: 'ASSUMED' } ] });
            const back = await c.entities.BidEstimate.filter({ bid_opportunity_id: bid.id });
            return { bid, e, back }; }""", org_id)
        rec('estimate with line items (create + filter by bid)', len(est['back']) == 1 and len(est['back'][0]['line_items']) == 2, f"estimate={est['e']['id']}")
        page.goto(BASE + f"/BidDetail?id={est['bid']['id']}"); page.wait_for_timeout(3500)
        page.screenshot(path=str(SHOTS / '06-bid-detail-390.png'))

        # 6 file upload (bytes land in the gateway blob store, readable back)
        up = hook("""async () => { const c = window.__MYGSIS_LOCAL__;
            const f = new File(['FAKE TEST FILE - not a real document'], 'TEST-fake-upload.txt', { type: 'text/plain' });
            const r = await c.integrations.Core.UploadFile({ file: f });
            const body = await (await fetch(r.file_url, { credentials: 'include' })).text();
            const doc = await c.entities.Document.create({ name: 'TEST-fake-upload.txt', file_url: r.file_url });
            return { r, body, doc }; }""")
        blobs = list((STACK / 'files' / 'blobs').rglob('*'))
        rec('file upload (stored + read back)', up['body'] == 'FAKE TEST FILE - not a real document' and any(b.is_file() for b in blobs), up['r']['file_url'])

        # 7a reload persistence: plain page reload
        page.reload(); page.wait_for_timeout(3500)
        r1 = hook("async (id) => (await window.__MYGSIS_LOCAL__.entities.Project.get(id)).name", proj['id'])
        rec('reload persistence (page reload, still signed in, data kept)', page.locator('[data-testid=local-login-form]').count() == 0 and r1 == 'TEST Project Alpha (FAKE DATA)', r1)
        # 7b restart persistence: stop BOTH the gateway and serve.py, start them again, reload
        stop('app'); stop('gw'); start_gateway(); start_app()
        page.goto(BASE + '/Projects'); page.wait_for_timeout(3500)
        still = hook("""async (ids) => { const c = window.__MYGSIS_LOCAL__;
            const p = await c.entities.Project.get(ids.p); const e = await c.entities.BidEstimate.get(ids.e);
            const me = await c.auth.me(); return { p: p.name, n: e.line_items.length, org: me.organization_id }; }""", {'p': proj['id'], 'e': est['e']['id']})
        rec('restart persistence (gateway + app server restarted, session and data kept)', still['p'] == 'TEST Project Alpha (FAKE DATA)' and still['n'] == 2 and still['org'] == org_id, json.dumps(still))

        # 7c gateway-first function route (gateway/functions/ping.mjs) still reachable through the adapter
        pg_ = hook("async () => (await window.__MYGSIS_LOCAL__.functions.invoke('ping', {x: 1})).data")
        rec('gateway function route used first (ping.mjs)', bool(pg_ and pg_.get('ok')), json.dumps(pg_)[:120])
        # 8 functions + stubs + delete + pluralization
        fn = hook("""async (pid) => { const c = window.__MYGSIS_LOCAL__;
            const t = await c.functions.invoke('createTask', { data: { title: 'TEST task (FAKE)', project_id: pid } });
            const tasks = await c.functions.invoke('getProjectTasks', { projectId: pid });
            const pd = await c.functions.invoke('getProjectData', { projectId: pid });
            const ds = await c.functions.invoke('createDocuSignEnvelope', {});
            const z = await c.functions.invoke('syncDropbox', {});
            let mail = null; try { await c.integrations.Core.SendEmail({ to: 'x@example.test' }); } catch (e) { mail = e.message; }
            const del = await c.entities.Task.delete(t.data.id);
            const after = await c.entities.Task.filter({ project_id: pid });
            return { task: t.data.id, ntasks: tasks.data.length, pd: pd.data.name, ds: ds.data, z: z.data, mail, del, nafter: after.length }; }""", proj['id'])
        rec('data functions (createTask/getProjectTasks/getProjectData)', fn['ntasks'] == 1 and fn['pd'] == 'TEST Project Alpha (FAKE DATA)')
        rec("integrations stubbed 'not configured in local edition'", fn['ds']['status'] == 'not_configured' and fn['z']['status'] == 'not_configured' and 'Not configured in local edition' in (fn['mail'] or ''), fn['ds']['message'])
        rec('delete is a soft delete on the gateway', fn['del'].get('deleted') == 'soft' and fn['nafter'] == 0)
        tables = subprocess.run(['node', '-e', "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1]);console.log(JSON.stringify(d.prepare(\"SELECT DISTINCT app, entity FROM app_records\").all()))", str(STACK / 'data' / 'gsis.db')], capture_output=True, text=True).stdout
        ents = json.loads(tables or '[]')
        rec('no naive pluralized names (bid_opportunitys) and app=mygsis', all(e['app'] == 'mygsis' for e in ents) and not any(e['entity'].endswith('ys') for e in ents), ','.join(sorted({e['entity'] for e in ents})))

        # 9 smoke every route
        cfg = (REPO / 'src' / 'pages.config.js').read_text()
        pages = re.findall(r'^\s+"([A-Za-z0-9-]+)": [A-Za-z0-9_]+,?$', cfg.split('\nexport const PAGES = {')[1].split('}')[0], re.M)
        extra = ['', 'EstimatorWizard', 'WIPReport', 'OwnerActionItems', 'OpsDashboard', 'ResourceBoard']
        routes = list(dict.fromkeys(pages + extra))
        smoke = []
        for r in routes:
            errs = []
            h = lambda e, errs=errs: errs.append(str(e)[:300])
            page.on('pageerror', h)
            gwfail = []
            hr = lambda resp, gwfail=gwfail: gwfail.append(f"{resp.status} {resp.url.replace(BASE,'')}") if '/api/v1/' in resp.url and resp.status >= 400 else None
            page.on('response', hr)
            try:
                page.goto(f'{BASE}/{r}', timeout=20000); page.wait_for_timeout(1800)
                body = page.inner_text('body')[:4000]
            except Exception as e:
                body = ''; errs.append('nav: ' + str(e)[:200])
            page.remove_listener('pageerror', h); page.remove_listener('response', hr)
            path = page.url.replace(BASE, '')
            crashed = 'Something went wrong' in body
            notfound = 'Page Not Found' in body
            blank = len(body.strip()) < 20
            status = 'BREAKS' if (crashed or blank) else ('NOT_FOUND' if notfound else ('LOADS_WITH_ERRORS' if errs else 'LOADS'))
            smoke.append({'route': '/' + r, 'landed': path, 'status': status, 'page_errors': errs[:3], 'gateway_4xx_5xx': sorted(set(gwfail))[:5]})
            if status != 'LOADS':
                page.screenshot(path=str(SHOTS / f"smoke-{(r or 'root').replace('/','_')}.png"))
        (OUT / 'route-smoke.json').write_text(json.dumps(smoke, indent=1))
        counts = {}
        for s in smoke: counts[s['status']] = counts.get(s['status'], 0) + 1
        rec('route smoke test ran on every route', len(smoke) == len(routes), json.dumps(counts))
        page.goto(BASE + '/Dashboard'); page.wait_for_timeout(2500); page.screenshot(path=str(SHOTS / '07-dashboard-after-390.png'))
        dpage = ctx.browser.new_page(viewport={'width': 1366, 'height': 800}) if False else None
        br.close()

    stop('app'); stop('gw')
    (OUT / 'results.json').write_text(json.dumps(results, indent=1))
    p = sum(r['status'] == 'PASS' for r in results); f = sum(r['status'] == 'FAIL' for r in results); s = sum(r['status'] == 'SKIP' for r in results)
    print(f'TOTAL pass={p} fail={f} skip={s}')
    return 1 if f else 0

if __name__ == '__main__':
    try:
        sys.exit(main())
    finally:
        for k in list(procs): stop(k)
