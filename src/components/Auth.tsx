import { useState, type FormEvent, type CSSProperties } from 'react';
import { signIn, signUp } from '../services/authService';

export function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');

    try {
      const { error } = isSignUp ? await signUp(email, password) : await signIn(email, password);
      if (error) {
        setMsg(error.message);
      } else if (isSignUp) {
        setMsg('Check your email for a confirmation link, or sign in.');
      }
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap" style={{ '--auth-logo': `url(assets/logo.png)` } as CSSProperties}>
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand" style={{ justifyContent: 'center' }}>
          <img src="assets/logo.png" alt="FixFlow Logo" style={{ height: 200, width: 'auto' }} />
        </div>
        <p className="muted" style={{ marginBottom: '1rem' }}>
          {isSignUp ? 'Create an account to report local issues' : 'Sign in to your workspace'}
        </p>

        <label className="field">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>

        <label className="field">
          Password
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>

        {msg && <p className="msg">{msg}</p>}

        <button
          className="btn primary full"
          disabled={busy}
          type="submit"
          style={{ marginTop: '0.85rem' }}
        >
          {busy ? 'Please wait…' : isSignUp ? 'Create Account' : 'Sign In'}
        </button>

        <button
          type="button"
          className="btn full"
          style={{ marginTop: '0.55rem' }}
          onClick={() => {
            setIsSignUp((v) => !v);
            setMsg('');
          }}
        >
          {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
        </button>
      </form>
    </div>
  );
}
