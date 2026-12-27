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
    <div style={{ maxWidth: 1200, margin: '24px auto', padding: '0 16px', background: '#fff', color: '#172033' }}>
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