import { useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../api.js';

export default function CreateProjectModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Project name is required');
    setBusy(true);
    try {
      const { project } = await api('/projects', { method: 'POST', body: { name, description } });
      onCreated(project);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="New project" onClose={onClose}>
      <form className="modal-body" onSubmit={submit} noValidate>
        <label className="field">
          Project name
          <input
            type="text"
            value={name}
            maxLength={60}
            placeholder="e.g. Website redesign"
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>
        <label className="field">
          Description <span className="optional">(optional)</span>
          <textarea
            rows={3}
            value={description}
            maxLength={300}
            placeholder="What is this project about?"
            onChange={(e) => setDescription(e.target.value)}
          />
          <span className="field-count">{description.length} / 300</span>
        </label>
        <p className="form-error" role="alert">{error}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
