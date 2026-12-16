import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from '../components/Navbar.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    const name = form.name.trim();
    const email = form.email.trim();
    // Same rules as the server, so mistakes are caught before the request
    if (name.length < 2 || name.length > 50) return setError('Name must be 2 to 50 characters');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Please enter a valid email address');
    if (form.password.length < 6 || form.password.length > 72) return setError('Password must be 6 to 72 characters');
    if (form.password !== form.confirm) return setError('Passwords do not match');

    setBusy(true);
    try {
      await register(name, email, form.password);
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
        <h1 className="auth-title">Create your account</h1>
        <p className="auth-sub">Plan projects and track tasks with your team.</p>

        <form onSubmit={submit} noValidate>
          <label className="field">
            Full name
            <input type="text" value={form.name} maxLength={50} autoComplete="name" onChange={set('name')} autoFocus />
          </label>
          <label className="field">
            Email
            <input type="email" value={form.email} autoComplete="email" onChange={set('email')} />
          </label>
          <PasswordInput label="Password" value={form.password} maxLength={72} autoComplete="new-password" placeholder="At least 6 characters" onChange={set('password')} />
          <PasswordInput label="Confirm password" value={form.confirm} maxLength={72} autoComplete="new-password" onChange={set('confirm')} />
          <p className="form-error" role="alert">{error}</p>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </main>
    </div>
  );
}
