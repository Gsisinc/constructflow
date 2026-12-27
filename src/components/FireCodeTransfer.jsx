import React, { useEffect, useState } from 'react';

const FIRECODE_ORIGINS = ['https://observant-fire-code-flow.base44.app'];
const GSIS_ORGANIZATION = '6adcb7e767af19a8b23d2e0f';

// Receives a drawing only from the FireCode window that opened this page.
export default function FireCodeTransfer({ online, organizationId, onSaved }) {
  const [incoming, setIncoming] = useState(null);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('from') !== 'firecode' || !window.opener) return undefined;
    let active = true, received = false;
    const opener = window.opener;
    const announce = () => {
      if (!active || received || opener.closed) return;
      for (const origin of FIRECODE_ORIGINS) opener.postMessage({ type: 'gsis-firecode-ready' }, origin);
    };
    const receive = async (e) => {
      if (!active || received || e.source !== opener || !FIRECODE_ORIGINS.includes(e.origin)) return;
      if (e.data?.type !== 'gsis-firecode-drawing') return;
      const p = e.data.payload;
      if (!p || p.action !== 'submit' || typeof p.projectId !== 'string' || !p.projectId.startsWith('firecode-') || !p.drawing) return;
      received = true;
      if (organizationId !== GSIS_ORGANIZATION) {
        setMessage('MYGSIS is signed in to a different organization. Sign in to Golden State Integrated Systems before saving this drawing.');
        return;
      }
      setIncoming({ payload: p, origin: e.origin });
      opener.postMessage({ type: 'gsis-firecode-received' }, e.origin);
      try {
        const v = await online({ action: 'preview', organizationId, drawing: p.drawing, context: p.context });
        if (active) setPreview(v.generated);
      } catch (err) { if (active) setMessage(err.message || String(err)); }
    };
    window.addEventListener('message', receive);
    announce();
    const timer = setInterval(announce, 1000);
    return () => { active = false; clearInterval(timer); window.removeEventListener('message', receive); };
  }, [online, organizationId]);

  async function save() {
    if (!incoming || !preview || busy || saved) return;
    setBusy(true); setMessage('');
    try {
      const p = incoming.payload;
      const r = await online({ action: 'submit', organizationId, projectId: p.projectId, drawing: p.drawing, context: p.context, publishToMygsis: true });
      setSaved(true);
      setMessage('The takeoff, scope and workflow are saved in MYGSIS.');
      if (window.opener && !window.opener.closed) window.opener.postMessage({ type: 'gsis-firecode-saved' }, incoming.origin);
      await onSaved?.(r.project?.projectId || p.projectId);
    } catch (err) { setMessage(err.message || String(err)); }
    finally { setBusy(false); }
  }

  if (!incoming && !message) return null;
  return <section style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 16, marginBottom: 16 }}>
    <h2 style={{ fontSize: 18, fontWeight: 700 }}>Drawing from FireCode</h2>
    {incoming && <p>{incoming.payload.drawing.name || incoming.payload.projectId} — {(incoming.payload.drawing.devices || []).length} devices, {(incoming.payload.drawing.circuits || []).length} circuits</p>}
    {preview && <details><summary>Scope and workflow preview</summary><p style={{ whiteSpace: 'pre-wrap' }}>{preview.scope?.text}</p></details>}
    {incoming && !saved && <button type="button" disabled={!preview || busy} onClick={save} style={{ marginTop: 10, padding: '7px 12px' }}>{busy ? 'Saving…' : 'Save drawing and generate workflow'}</button>}
    {message && <p role="status">{message}</p>}
  </section>;
}