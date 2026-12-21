import { useState } from 'react';
import { useStore } from '../store.jsx';
import Logo from './Logo.jsx';

const KEY = 'hb_age_ok';
const saved = () => {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
};

/** Full-screen birth date check. Only the passed age is stored, never the birth date. */
export default function AgeGate({ children }) {
  const min = useStore().cfg.min_age;
  const [passed, setPassed] = useState(saved);
  const [birth, setBirth] = useState('');
  const [error, setError] = useState('');

  if (!min) return null;
  if (passed >= min) return children;

  function submit(e) {
    e.preventDefault();
    const limit = new Date();
    limit.setFullYear(limit.getFullYear() - min);
    if (birth > limit.toLocaleDateString('en-CA')) return setError(`You must be ${min} or older to enter.`);
    try { localStorage.setItem(KEY, String(min)); } catch { /* ignore */ }
    setPassed(min);
  }

  return (
    <main className="age-gate">
      <form className="card form" onSubmit={submit}>
        <Logo />
        <h1>How old are you?</h1>
        <label>
          Birth date
          <input type="date" value={birth} min="1900-01-01" max={new Date().toLocaleDateString('en-CA')} onChange={(e) => setBirth(e.target.value)} required />
        </label>
        {error && <div className="alert bad" role="alert">{error}</div>}
        <button className="btn block">Enter the shop</button>
      </form>
    </main>
  );
}
