import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from '../components/Navbar.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError('Email and password are required');
    setBusy(true);
    try {
      await login(email.trim(), password);
      // GuestOnly in App.jsx redirects to the right page once the user is set
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-theme"><ThemeToggle /></div>
      <main className="auth-card card">
        <div className="auth-brand"><Logo /></div>
        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-sub">Log in to see your projects and tasks.</p>

        <form onSubmit={submit} noValidate>
          <label className="field">
            Email
            <input type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} autoFocus />
          </label>
          <PasswordInput label="Password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
          <p className="form-error" role="alert">{error}</p>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="auth-switch">
          New to TaskFlow? <Link to="/register">Create an account</Link>
        </p>
      </main>
    </div>
  );
}
