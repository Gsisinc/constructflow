import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import '@/lib/salesEstimatesUI';
import parserSource from '@/lib/salesEstimatesParser';

let pythonPromise = null;
async function getPython() {
  if (!pythonPromise) {
    pythonPromise = (async () => {
      const version = '0.27.7';
      const base = 'https://cdn.jsdelivr.net/pyodide/v' + version + '/full/';
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = base + 'pyodide.js';
          s.onload = resolve;
          s.onerror = () => reject(new Error('Could not load the workbook reader. You can import a JSON file exported by the local Sales & Estimates dashboard.'));
          document.head.appendChild(s);
        });
      }
      const py = await window.loadPyodide({ indexURL: base });
      py.FS.writeFile('/tmp/sales_estimates.py', parserSource, { encoding: 'utf8' });
      py.runPython("import sys\nsys.path.insert(0, '/tmp')\nimport sales_estimates");
      return py;
    })().catch(e => { pythonPromise = null; throw e; });
  }
  return pythonPromise;
}

async function invoke(payload) {
  const response = await base44.functions.invoke('salesEstimates', payload);
  const data = response?.data ?? response;
  if (data?.error) throw new Error(data.error);
  return data;
}

const cache = new WeakMap();
async function parse(file, org) {
  if (cache.has(file)) return cache.get(file);
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a file smaller than 20 MB.');
  let bundle;
  if (file.name.toLowerCase().endsWith('.json')) {
    const obj = JSON.parse(await file.text());
    if (obj?.format === 'gsis-sales-estimates') bundle = obj;
  }
  if (!bundle) {
    const py = await getPython();
    py.FS.writeFile('/tmp/sales-upload', new Uint8Array(await file.arrayBuffer()));
    const globals = py.globals.get('dict')();
    try {
      py.globals.set('_sales_filename', file.name);
      py.globals.set('_sales_org', org);
      const result = py.runPython("import json\nwith open('/tmp/sales-upload','rb') as f:\n _sales_parsed = sales_estimates.parse_file(f.read(), _sales_filename, _sales_org)\njson.dumps(_sales_parsed)");
      const parsed = JSON.parse(result);
      bundle = { format:'gsis-sales-estimates', version:1, organization_id:org, records:parsed.records, source_note:parsed.source_note, warnings:parsed.warnings };
    } catch (e) {
      const lines = String(e?.message || e).trim().split('\n');
      throw new Error(lines[lines.length - 1]);
    } finally {
      globals.destroy();
      try { py.FS.unlink('/tmp/sales-upload'); } catch (_) {}
    }
  }
  cache.set(file, bundle);
  return bundle;
}

async function syncInvoke(payload) {
  const response = await base44.functions.invoke('gsisLocalSync', payload);
  const data = response?.data ?? response;
  if (data?.error) throw new Error(data.error);
  return data;
}

function SyncConnection() {
  const [available, setAvailable] = useState(false);
  const [connections, setConnections] = useState([]);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const d = await syncInvoke({action:'pair_list'});
    setConnections(d.connections || []);
    setAvailable(true);
  }
  useEffect(() => { refresh().catch(() => {}); }, []);
  async function act(fn) {
    setBusy(true); setError('');
    try { await fn(); await refresh(); }
    catch(e) { setError(e.message || 'Unable to change the sync connection.'); }
    finally { setBusy(false); }
  }
  if (!available) return null;
  return <details style={{fontFamily:'Inter,system-ui,sans-serif',background:'#fff',color:'#0B1F3A',padding:'16px 24px',borderTop:'1px solid #cbd2dc'}}>
    <summary style={{cursor:'pointer',fontWeight:650}}>Local PC sync connection</summary>
    <p>Create a connection code, then enter it under Online sync connection in Sales &amp; Estimates on your PC. The code expires after 90 days and can be revoked here.</p>
    <button disabled={busy} onClick={() => act(async () => setCreated(await syncInvoke({action:'pair_create',label:'Local MYGSIS'})))}>Create connection code</button>
    {created && <div style={{marginTop:12}}>
      <label>Connection code (shown only once)<br/><input readOnly value={created.token} onFocus={e => e.target.select()} style={{width:'min(100%, 650px)',padding:8}}/></label>
      <button onClick={() => setCreated(null)}>Hide code</button>
    </div>}
    {error && <p role="alert" style={{color:'#b42318'}}>{error}</p>}
    <ul>{connections.map(c => <li key={c.id}>{c.label} · {c.revoked ? 'Revoked' : 'Expires ' + new Date(c.expires_at).toLocaleString('en-US',{timeZone:'America/Los_Angeles'}) + ' PT'} {!c.revoked && <button disabled={busy} onClick={() => act(async () => {await syncInvoke({action:'pair_revoke',connection_id:c.id}); if(created?.connection_id===c.id)setCreated(null);})}>Revoke</button>}</li>)}</ul>
  </details>;
}

export default function SalesEstimates() {
  const ref = useRef(null);
  useEffect(() => {
    const host = document.createElement('div');
    ref.current.appendChild(host);
    window.GSISSalesUI.mount(host, {
      home:'/Dashboard',
      load:() => invoke({action:'load'}),
      exportData:() => invoke({action:'export'}),
      importFile:async (file, preview, org) => invoke({action:'import', organization_id:org, preview, filename:file.name, bundle:await parse(file, org)}),
      resolve:(r, org) => invoke({action:'resolve', organization_id:org, id:r.id, fingerprint:r.fingerprint}),
      bidUrl:b => b.entity === 'BidOpportunity' ? '/BidOpportunityDetail?id=' + encodeURIComponent(b.entity_id)
        : b.entity === 'Bid' ? '/BidDetail?id=' + encodeURIComponent(b.entity_id)
        : b.linked_id ? '/BidOpportunityDetail?id=' + encodeURIComponent(b.linked_id) : ''
    });
    return () => host.remove();
  }, []);
  return <><div ref={ref} /><SyncConnection /></>;
}