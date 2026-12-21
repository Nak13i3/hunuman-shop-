import { useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { go } from '../utils.js';

export default function Auth() {
  const { login, user } = useStore();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (user) {
    return (
      <div className="empty big">
        <h1>You are signed in as {user.name}</h1>
        <a className="btn" href="#/account">My account</a>
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post(mode === 'login' ? '/auth/login' : '/auth/register', form);
      login(r.token, r.user);
      go(r.user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form narrow" onSubmit={submit}>
      <h1>{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
      {mode === 'register' && (
        <>
          <label>Full name<input value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" /></label>
          <label>Phone (optional)<input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></label>
        </>
      )}
      <label>Email<input type="email" value={form.email} onChange={set('email')} required autoComplete="email" /></label>
      <label>
        Password
        <input type="password" value={form.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      </label>
      {mode === 'register' && <p className="muted">At least 8 characters.</p>}
      {error && <div className="alert bad" role="alert">{error}</div>}
      <button className="btn block" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <p className="muted center">
        {mode === 'login' ? 'New here? ' : 'Already have an account? '}
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </form>
  );
}
