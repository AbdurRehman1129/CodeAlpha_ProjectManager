import { useState } from 'react';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { api } from '../api.js';
import { PRIORITIES, STATUSES, timeAgo, toDateInput } from '../utils.js';

// Create or edit a task. mode: 'create' | 'edit'
export default function TaskModal({ mode, task, defaultStatus = 'todo', project, me, onClose, onSaved, onDeleted }) {
  const editing = mode === 'edit';
  const start = editing
    ? {
        title: task.title,
        description: task.description || '',
        status: task.status,
        priority: task.priority,
        assignee: task.assignee ? task.assignee.id : '',
        dueDate: toDateInput(task.dueDate),
      }
    : { title: '', description: '', status: defaultStatus, priority: 'medium', assignee: '', dueDate: '' };

  const [form, setForm] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    const title = form.title.trim();
    if (!title) return setError('Title is required');
    if (title.length > 120) return setError('Title can be at most 120 characters');

    setBusy(true);
    try {
      if (editing) {
        // Only send what changed
        const body = {};
        if (title !== start.title) body.title = title;
        if (form.description.trim() !== start.description) body.description = form.description.trim();
        if (form.status !== start.status) body.status = form.status;
        if (form.priority !== start.priority) body.priority = form.priority;
        if (form.assignee !== start.assignee) body.assignee = form.assignee || null;
        if (form.dueDate !== start.dueDate) body.dueDate = form.dueDate || null;
        if (!Object.keys(body).length) return onClose();
        const r = await api(`/tasks/${task.id}`, { method: 'PUT', body });
        onSaved(r.task, 'updated');
      } else {
        const r = await api(`/projects/${project.id}/tasks`, {
          method: 'POST',
          body: {
            title,
            description: form.description.trim(),
            status: form.status,
            priority: form.priority,
            assignee: form.assignee || null,
            dueDate: form.dueDate || null,
          },
        });
        onSaved(r.task, 'created');
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function doDelete() {
    setBusy(true);
    try {
      await api(`/tasks/${task.id}`, { method: 'DELETE' });
      onDeleted(task.id);
    } catch (err) {
      setConfirmDelete(false);
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal title={editing ? 'Edit task' : 'New task'} onClose={onClose} wide>
        <form className="modal-body" onSubmit={submit} noValidate>
          <label className="field">
            Title
            <input type="text" value={form.title} maxLength={120} placeholder="What needs to be done?" onChange={set('title')} autoFocus />
          </label>

          <label className="field">
            Description <span className="optional">(optional)</span>
            <textarea rows={4} value={form.description} maxLength={2000} placeholder="Add details, links, acceptance criteria…" onChange={set('description')} />
          </label>

          <div className="form-grid">
            <label className="field">
              Status
              <select value={form.status} onChange={set('status')}>
                {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label className="field">
              Priority
              <select value={form.priority} onChange={set('priority')}>
                {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            <label className="field">
              Assignee
              <select value={form.assignee} onChange={set('assignee')}>
                <option value="">Unassigned</option>
                {project.members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.id ? ' (you)' : ''}</option>)}
              </select>
              {form.assignee !== me.id && (
                <button type="button" className="link-btn" onClick={() => setForm((f) => ({ ...f, assignee: me.id }))}>Assign to me</button>
              )}
            </label>
            <label className="field">
              Due date
              <input type="date" value={form.dueDate} onChange={set('dueDate')} />
              {form.dueDate && (
                <button type="button" className="link-btn" onClick={() => setForm((f) => ({ ...f, dueDate: '' }))}>Clear date</button>
              )}
            </label>
          </div>

          {editing && (
            <p className="muted small task-info">
              Created by {task.createdBy ? task.createdBy.name : 'someone'} · {timeAgo(task.createdAt)}
            </p>
          )}

          <p className="form-error" role="alert">{error}</p>
          <div className="modal-actions modal-actions-split">
            {editing
              ? <button type="button" className="btn btn-ghost danger-text" onClick={() => setConfirmDelete(true)} disabled={busy}>Delete task</button>
              : <span />}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !form.title.trim()}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete task?"
          message={`"${task.title}" and its comments will be permanently deleted.`}
          busy={busy}
          onConfirm={doDelete}
          onCancel={() => !busy && setConfirmDelete(false)}
        />
      )}
    </>
  );
}
