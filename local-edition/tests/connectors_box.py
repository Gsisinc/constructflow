"""Cross-app connector proof on the box (FAKE data, throwaway DB): PC gateway code (server.mjs ba7651e5),
FireCode dist-local on 5180 served by that gateway, MYGSIS dist-local via serve.py on 5190. Headless only."""
import json, os, shutil, signal, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
REPO = Path('/workspace/mygsis-local'); OUT = Path(sys.argv[1]); (OUT / 'shots').mkdir(parents=True, exist_ok=True)
STACK = Path('/tmp/connectors-stack'); shutil.rmtree(STACK, ignore_errors=True)
def up(u, t=25):
    e = time.time() + t
    while time.time() < e:
        try: urllib.request.urlopen(u, timeout=2); return True
        except Exception: time.sleep(0.3)
    return False
gw = subprocess.Popen(['node', 'server.mjs'], cwd='/tmp/pc-gateway', env={**os.environ, 'GSIS_STACK_DIR': str(STACK), 'GSIS_GATEWAY_PORT': '18770',
     'FIRECODE_PORT': '5180', 'FIRECODE_DIST': '/workspace/firecode-local/dist-local', 'FIRECODE_ENGINE_DIR': '/workspace/firecode-local/src/lib', 'OLLAMA_URL': 'http://127.0.0.1:9'},
     stdout=open(OUT / 'conn-gateway.log', 'w'), stderr=subprocess.STDOUT)
app = subprocess.Popen([sys.executable, str(REPO / 'local-edition/serve.py')], env={**os.environ, 'MYGSIS_PORT': '5190', 'GSIS_GATEWAY_PORT': '18770', 'MYGSIS_DIST': str(REPO / 'dist-local')},
     stdout=open(OUT / 'conn-serve.log', 'w'), stderr=subprocess.STDOUT)
res = {}
try:
    assert up('http://127.0.0.1:18770/api/v1/health') and up('http://127.0.0.1:5190/__mygsis_local_health') and up('http://127.0.0.1:5180/')
    with sync_playwright() as pw:
        br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        m = ctx.new_page(); m.goto('http://127.0.0.1:5190/'); m.wait_for_selector('[data-testid=local-setup-form]')
        for k, v in [('full_name', 'TEST-DEV Admin'), ('email', 'test-dev@example.test'), ('password', 'fake-pass-1234'), ('confirm', 'fake-pass-1234')]: m.fill(f'input[name={k}]', v)
        m.click('button[type=submit]'); m.wait_for_url('**/Onboarding', timeout=20000)
        m.evaluate("() => window.__MYGSIS_LOCAL__.functions.invoke('setupOrganization', {action:'create', org_name:'TEST-DEV Org 12/6'})")
        org = m.evaluate("async () => (await window.__MYGSIS_LOCAL__.auth.me()).organization_id")
        # 1 MYGSIS -> gateway
        job = m.evaluate("(org) => window.__MYGSIS_LOCAL__.entities.Project.create({ name: 'TEST-DEV MYGSIS job 12/6', status: 'active', organization_id: org, client_name: 'TEST client' })", org)
        api = ctx.request.get(f"http://127.0.0.1:18770/api/v1/entities/Project/{job['id']}", headers={'x-gsis-app': 'firecode'}).json()
        res['mygsis_job'] = {'id': job['id'], 'gateway_readback_name': api.get('name'), 'row_version': api.get('row_version')}
        db = subprocess.run(['node', '-e', "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1]);console.log(JSON.stringify(d.prepare('SELECT id,name FROM design_projects WHERE id=?').get(process.argv[2])))", str(STACK / 'data/gsis.db'), job['id']], capture_output=True, text=True).stdout.strip()
        res['mygsis_job']['db_row'] = db
        # 2 FireCode sees it (same browser profile => same 127.0.0.1 session cookie)
        f = ctx.new_page(); f.goto('http://127.0.0.1:5180/'); f.wait_for_timeout(6000)
        res['firecode_page_url'] = f.url
        res['firecode_ui_shows_mygsis_job'] = f.get_by_text('TEST-DEV MYGSIS job 12/6').count() > 0
        res['firecode_api_list_has_job'] = any(p.get('id') == job['id'] for p in f.evaluate("async () => (await (await fetch('/api/v1/entities/Project', {credentials:'include', headers:{'x-gsis-app':'firecode'}})).json())"))
        f.screenshot(path=str(OUT / 'shots/BOX-firecode-5180-shows-TEST-DEV-job-390.png'))
        fc = f.evaluate("""async () => (await (await fetch('/api/v1/entities/Project', { method: 'POST', credentials: 'include',
            headers: { 'content-type': 'application/json', 'x-gsis-request': '1', 'x-gsis-app': 'firecode' },
            body: JSON.stringify({ name: 'TEST-DEV FireCode project 12/6', status: 'draft', is_test_project: true }) })).json())""")
        res['firecode_project'] = {'id': fc.get('id'), 'name': fc.get('name')}
        # FireCode -> MYGSIS
        res['mygsis_adapter_sees_firecode_project'] = any(p.get('id') == fc.get('id') for p in m.evaluate("() => window.__MYGSIS_LOCAL__.entities.Project.list()"))
        m.goto('http://127.0.0.1:5190/Projects'); m.wait_for_timeout(4000)
        res['mygsis_ui_shows_firecode_project'] = m.get_by_text('TEST-DEV FireCode project 12/6').count() > 0
        res['mygsis_ui_shows_own_job'] = m.get_by_text('TEST-DEV MYGSIS job 12/6').count() > 0
        m.screenshot(path=str(OUT / 'shots/BOX-mygsis-5190-shows-TEST-DEV-records-390.png'))
        f.goto('http://127.0.0.1:5180/'); f.wait_for_timeout(5000)
        res['firecode_ui_shows_both'] = [f.get_by_text(n).count() > 0 for n in ('TEST-DEV MYGSIS job 12/6', 'TEST-DEV FireCode project 12/6')]
        f.screenshot(path=str(OUT / 'shots/BOX-firecode-5180-shows-both-TEST-DEV-390.png'))
        # cleanup: soft-delete ONLY the TEST-DEV records this script created
        dele = []
        for rid in (job['id'], fc.get('id')):
            r = m.evaluate("(id) => window.__MYGSIS_LOCAL__.entities.Project.delete(id)", rid); dele.append({'id': rid, 'result': r})
        res['deleted'] = dele
        res['after_delete_remaining'] = len(m.evaluate("() => window.__MYGSIS_LOCAL__.entities.Project.list()"))
        br.close()
finally:
    for p in (app, gw): p.send_signal(signal.SIGTERM); p.wait(10)
(OUT / 'connectors.json').write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
