import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import '@/lib/gsdProjectExport';
import FireCodeTransfer from '@/components/FireCodeTransfer';

export default function DrawingTakeoff() {
  const ref = useRef(null);
  const [error, setError] = useState('');
  const [localAvailable, setLocalAvailable] = useState(false);
  const [transfer, setTransfer] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const host = document.createElement('div');
    ref.current.appendChild(host);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);

    (async () => {
      try {
        const user = await base44.auth.me();
        let preferences = user?.preferences || {};
        if (typeof preferences === 'string') {
          try { preferences = JSON.parse(preferences); } catch { preferences = {}; }
        }
        const organizationId = user?.organization_id || preferences?.mygsis?.organization_id;
        if (!organizationId) throw new Error('No organization is assigned to this account.');
        const api = window.GSDProjectExport;
        const online = api.client.base44Endpoint(base44);
        const client = {
          native: true,
          projectUrl: id => '/ProjectDetail?id=' + encodeURIComponent(id),
          call: async body => ({ target: 'online', data: await online(body), sync: null }),
          sync: async () => ({ inSync: false, pending: true, reason: 'Synchronization runs from the PC when it is available.' })
        };
        if (cancelled) return;
        const panel = api.ui.mountProjectPanel(host, { client, organizationId });
        await panel.refresh();
        if (!cancelled) setTransfer({ online, organizationId, onSaved: async (id) => { await panel.refresh(); await panel.open(id); } });
        const params = new URLSearchParams(window.location.search);
        let exportId = params.get('export');
        const projectId = params.get('project');
        if (projectId && !cancelled) {
          const available = await online({ action: 'nativeProjects', organizationId });
          const project = available.projects.find(p => p.id === projectId);
          if (project) {
            exportId = exportId || project.exportId;
            const select = host.querySelector('select[aria-label="MYGSIS project"]');
            if (select) {
              select.value = project.id;
              const input = host.querySelector('input[aria-label="Project ID"]');
              if (input && project.exportId) input.value = project.exportId;
            }
          }
        }
        if (exportId && !cancelled) await panel.open(exportId);
      } catch (e) {
        if (!cancelled) setError(e.message || String(e));
      }
    })();

    fetch('http://127.0.0.1:5190/__gsis/gsd-project-export/health', { signal: controller.signal, credentials: 'omit' })
      .then(r => r.json())
      .then(h => { if (!cancelled && h?.app === 'mygsis-local' && h?.drawingTakeoff) setLocalAvailable(true); })
      .catch(() => {})
      .finally(() => clearTimeout(timer));

    return () => { cancelled = true; clearTimeout(timer); controller.abort(); host.remove(); };
  }, []);

  return (
    <div className="dt-page" style={{ maxWidth: 1200, margin: '24px auto', padding: '0 16px', background: '#fff', color: '#172033' }}>
      <style>{`
        .dt-page { padding: 24px 16px; border-radius: 12px; font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
        .dt-page, .dt-page * { color: #172033 !important; color-scheme: light; box-sizing: border-box; }
        .dt-page h1 { color: #0B1F3A !important; font-size: 24px; line-height: 1.25; font-weight: 700; margin: 0 0 8px; }
        .dt-page h2 { color: #0B1F3A !important; font-size: 18px; line-height: 1.3; font-weight: 600; margin: 20px 0 8px; }
        .dt-page h3, .dt-page summary { color: #0B1F3A !important; font-weight: 600; }
        .dt-page p { margin: 8px 0; line-height: 1.5; }
        .dt-page a { color: #1D4ED8 !important; text-decoration: underline; }
        .dt-page > div > div:nth-of-type(1),
        .dt-page > div > div:nth-of-type(2),
        .dt-page div:has(> input[type="number"]) {
          display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 12px 0;
        }
        .dt-page input, .dt-page select, .dt-page textarea {
          background: #ffffff !important; color: #172033 !important; border: 1px solid #94A3B8 !important;
          border-radius: 6px; padding: 8px 10px; min-width: 180px; max-width: 100%; font-size: 14px; line-height: 1.3;
        }
        .dt-page input[type="file"] { padding: 6px 8px; cursor: pointer; }
        .dt-page input:focus, .dt-page select:focus, .dt-page textarea:focus { outline: 2px solid #C9A227; outline-offset: 1px; }
        .dt-page button {
          background: #ffffff !important; color: #0B1F3A !important; border: 1px solid #94A3B8 !important;
          border-radius: 6px; padding: 8px 12px; font-size: 14px; font-weight: 600; line-height: 1.3; cursor: pointer;
        }
        .dt-page button:hover { background: #F1F5F9 !important; border-color: #0B1F3A !important; }
        .dt-page button + button { margin-left: 8px; }
        .dt-page details { margin: 12px 0; border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 12px; background: #ffffff; }
        .dt-page summary { cursor: pointer; padding: 4px 0; }
        .dt-page table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 14px; }
        .dt-page th { background: #F1F5F9; color: #0B1F3A !important; text-align: left; padding: 8px 6px; border-bottom: 1px solid #CBD5E1; font-weight: 600; }
        .dt-page td { padding: 8px 6px; border-bottom: 1px solid #E2E8F0; vertical-align: top; color: #172033 !important; }
        .dt-page td select, .dt-page td input { min-width: 120px; }
        .dt-page td button { margin-top: 4px; }
        .dt-page [role="status"] { color: #334155 !important; font-size: 14px; margin: 8px 0; }
        .dt-page [role="alert"] { color: #991B1B !important; background: #FEF2F2; border: 1px solid #FCA5A5; border-radius: 8px; padding: 10px 12px; margin: 10px 0; }
        .dt-page [role="alert"] * { color: #991B1B !important; }
        .dt-page > section { background: #F8FAFC; border: 1px solid #CBD5E1 !important; border-radius: 8px; padding: 14px 16px; margin: 16px 0; }
        .dt-page > section h2 { margin-top: 0; }
        .dt-page > section details { margin: 8px 0; }
        .dt-page > section button { margin-top: 8px; }
      `}</style>
      {localAvailable && (
        <p role="status">
          Your PC is available.{' '}
          <a href="http://127.0.0.1:5190/drawing-takeoff">Open Drawing Takeoff in local MYGSIS</a>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {transfer && <FireCodeTransfer {...transfer} />}
      <div ref={ref} />
    </div>
  );
}