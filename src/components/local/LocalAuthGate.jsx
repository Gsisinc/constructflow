import React, { useCallback, useEffect, useState } from 'react';
import { appClient } from '@/api/appClient';

// MYGSIS local edition sign-in. Accounts live in the shared local gateway (127.0.0.1:8770);
// Kemar creates the first (admin) account himself on first run. Nothing leaves this PC.
const Shell = ({ title, subtitle, children }) => (
  <div className="min-h-screen w-full flex items-center justify-center px-4 py-8" style={{ background: '#102a43', colorScheme: 'light' }}>
    {/* Inline colors on purpose: the app's dark theme CSS must not recolor the sign-in card. */}
    <div className="w-full max-w-sm rounded-2xl shadow-xl p-6 space-y-4" style={{ background: '#ffffff', color: '#0f172a' }} data-testid="local-auth-card">
      <div className="text-center space-y-1">
        <div className="text-2xl font-bold tracking-tight" style={{ color: '#102a43' }}>MYGSIS</div>
        <div className="text-xs font-semibold uppercase tracking-wider text-amber-600">Local edition</div>
        <h1 className="text-lg font-semibold pt-2" style={{ color: '#0f172a' }}>{title}</h1>
        {subtitle && <p className="text-sm" style={{ color: '#475569' }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  </div>
);

const Field = ({ label, ...props }) => (
  <label className="block text-left">
    <span className="text-sm font-medium" style={{ color: '#334155' }}>{label}</span>
    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-amber-500" style={{ background: '#ffffff', color: '#0f172a' }} {...props} />
  </label>
);

export default function LocalAuthGate({ children }) {
  const [state, setState] = useState('loading'); // loading | unreachable | setup | login | ready
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '' });

  const check = useCallback(async () => {
    setError('');
    try {
      const s = await appClient.auth.status();
      setState(s?.needs_setup ? 'setup' : s?.authenticated ? 'ready' : 'login');
    } catch (e) {
      setState('unreachable');
      setError(e.message);
    }
  }, []);

  useEffect(() => { check(); }, [check]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (state === 'setup') {
      if (form.password.length < 8) return setError('Use a password of at least 8 characters.');
      if (form.password !== form.confirm) return setError('The two passwords do not match.');
    }
    setBusy(true);
    try {
      if (state === 'setup') await appClient.auth.setup({ email: form.email.trim(), password: form.password, full_name: form.full_name.trim() });
      else await appClient.auth.login({ email: form.email.trim(), password: form.password });
      setForm({ full_name: '', email: '', password: '', confirm: '' });
      setState('ready');
    } catch (err) {
      setError(err.status === 401 ? 'Email or password is not correct.' : err.message);
    } finally {
      setBusy(false);
    }
  };

  if (state === 'ready') return children;
  if (state === 'loading') return <Shell title="Starting" subtitle="Connecting to the local GSIS gateway..." />;
  if (state === 'unreachable') {
    return (
      <Shell title="Local gateway not running" subtitle="MYGSIS (Local) stores its data in the shared GSIS gateway on this PC (127.0.0.1:8770). Start the GSIS gateway, then retry.">
        {error && <p className="text-xs text-slate-500 text-center" data-testid="local-auth-error">{error}</p>}
        <button type="button" onClick={check} className="w-full rounded-lg bg-[#102a43] py-2.5 text-white font-semibold">Retry</button>
      </Shell>
    );
  }
  const isSetup = state === 'setup';
  return (
    <Shell
      title={isSetup ? 'Create the first admin account' : 'Sign in'}
      subtitle={isSetup ? 'First run on this PC. This account is stored locally and is the administrator.' : 'Use your local MYGSIS account.'}
    >
      <form onSubmit={submit} className="space-y-3" data-testid={isSetup ? 'local-setup-form' : 'local-login-form'}>
        {isSetup && <Field label="Full name" name="full_name" autoComplete="name" value={form.full_name} onChange={set('full_name')} required />}
        <Field label="Email" name="email" type="email" autoComplete="username" value={form.email} onChange={set('email')} required />
        <Field label="Password" name="password" type="password" autoComplete={isSetup ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} required />
        {isSetup && <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />}
        {error && <p className="text-sm text-red-600" role="alert" data-testid="local-auth-error">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 py-2.5 text-[#102a43] font-semibold">
          {busy ? 'Please wait...' : isSetup ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </Shell>
  );
}
