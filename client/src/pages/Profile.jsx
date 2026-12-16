import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from '../components/Avatar.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Modal from '../components/Modal.jsx';

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const toast = useToast();

  // ----- profile details -----
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [confirmPw, setConfirmPw] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const emailChanged = email.trim().toLowerCase() !== user.email;
  const profileDirty = name.trim() !== user.name || emailChanged;

  async function saveProfile(e) {
    e.preventDefault();
    setProfileError('');
    const n = name.trim();
    const m = email.trim();
    if (n.length < 2 || n.length > 50) return setProfileError('Name must be 2 to 50 characters');
    if (!/^\S+@\S+\.\S+$/.test(m)) return setProfileError('Please enter a valid email address');
    if (emailChanged && !confirmPw) return setProfileError('Enter your current password to change your email');

    setSavingProfile(true);
    try {
      const r = await api('/auth/profile', { method: 'PUT', body: { name: n, email: m, currentPassword: confirmPw } });
      updateUser(r.user);
      setName(r.user.name);
      setEmail(r.user.email);
      setConfirmPw('');
      toast('Profile updated', 'success');
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  // ----- password -----
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const setPwField = (k) => (e) => setPw((p) => ({ ...p, [k]: e.target.value }));

  async function savePassword(e) {
    e.preventDefault();
    setPwError('');
    if (!pw.current) return setPwError('Enter your current password');
    if (pw.next.length < 6 || pw.next.length > 72) return setPwError('New password must be 6 to 72 characters');
    if (pw.next !== pw.confirm) return setPwError('New passwords do not match');

    setSavingPw(true);
    try {
      await api('/auth/password', { method: 'PUT', body: { currentPassword: pw.current, newPassword: pw.next } });
      setPw({ current: '', next: '', confirm: '' });
      toast('Password changed', 'success');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPw(false);
    }
  }

  // ----- delete account -----
  const [deleting, setDeleting] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delText, setDelText] = useState('');
  const [delError, setDelError] = useState('');
  const [delBusy, setDelBusy] = useState(false);

  function closeDelete() {
    if (delBusy) return;
    setDeleting(false); setDelPw(''); setDelText(''); setDelError('');
  }

  async function deleteAccount(e) {
    e.preventDefault();
    setDelError('');
    if (!delPw) return setDelError('Enter your password');
    if (delText.trim().toLowerCase() !== 'delete') return setDelError('Type DELETE to confirm');
    setDelBusy(true);
    try {
      await api('/auth/account', { method: 'DELETE', body: { password: delPw } });
      logout(); // clears the token; the router sends you to /login
    } catch (err) {
      setDelError(err.message);
      setDelBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Your profile</h1>
          <p className="muted">Update how you appear to your team and keep your account secure.</p>
        </div>
      </div>

      <div className="profile-hero card">
        <Avatar name={user.name} size="lg" />
        <div className="profile-hero-text">
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
        </div>
      </div>

      <div className="profile-grid">
        <form className="card profile-card" onSubmit={saveProfile} noValidate>
          <h2>Personal details</h2>
          <p className="muted small profile-card-sub">Your name is shown on tasks, comments and member lists.</p>
          <label className="field">
            Full name
            <input type="text" value={name} maxLength={50} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            Email
            <input type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
          </label>
          {emailChanged && (
            <PasswordInput
              label="Current password"
              hint="Needed to confirm the email change."
              value={confirmPw}
              autoComplete="current-password"
              onChange={(e) => setConfirmPw(e.target.value)}
            />
          )}
          <p className="form-error" role="alert">{profileError}</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" disabled={!profileDirty || savingProfile} onClick={() => { setName(user.name); setEmail(user.email); setConfirmPw(''); setProfileError(''); }}>
              Reset
            </button>
            <button type="submit" className="btn btn-primary" disabled={!profileDirty || savingProfile}>
              {savingProfile ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>

        <form className="card profile-card" onSubmit={savePassword} noValidate>
          <h2>Change password</h2>
          <p className="muted small profile-card-sub">Use at least 6 characters. You stay logged in on this device.</p>
          <PasswordInput label="Current password" value={pw.current} autoComplete="current-password" onChange={setPwField('current')} />
          <PasswordInput label="New password" value={pw.next} maxLength={72} autoComplete="new-password" onChange={setPwField('next')} />
          <PasswordInput label="Confirm new password" value={pw.confirm} maxLength={72} autoComplete="new-password" onChange={setPwField('confirm')} />
          <p className="form-error" role="alert">{pwError}</p>
          <div className="modal-actions">
            <button type="submit" className="btn btn-primary" disabled={savingPw || !pw.current || !pw.next}>
              {savingPw ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </form>
      </div>

      <section className="card danger-zone">
        <div>
          <h2>Delete account</h2>
          <p className="muted small">
            Permanently delete your account. Projects you own are deleted for everyone, including their tasks and comments.
            You are removed from projects you only joined. This cannot be undone.
          </p>
        </div>
        <button type="button" className="btn btn-danger" onClick={() => setDeleting(true)}>Delete my account</button>
      </section>

      {deleting && (
        <Modal title="Delete your account?" onClose={closeDelete} small>
          <form className="modal-body" onSubmit={deleteAccount} noValidate>
            <p className="confirm-text">
              This permanently deletes <strong>{user.email}</strong> and every project you own. Your teammates will lose those projects.
            </p>
            <PasswordInput label="Your password" value={delPw} autoComplete="current-password" autoFocus onChange={(e) => setDelPw(e.target.value)} />
            <label className="field">
              Type <strong>DELETE</strong> to confirm
              <input type="text" value={delText} autoComplete="off" onChange={(e) => setDelText(e.target.value)} />
            </label>
            <p className="form-error" role="alert">{delError}</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeDelete} disabled={delBusy}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={delBusy || !delPw || delText.trim().toLowerCase() !== 'delete'}>
                {delBusy ? 'Deleting…' : 'Delete forever'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
