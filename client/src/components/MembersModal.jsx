import { useState } from 'react';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Avatar from './Avatar.jsx';
import { api } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';

// Member list for a project. The owner can add and remove people, anyone else can leave.
export default function MembersModal({ project, user, online = [], onProjectChange, onLeft, onClose }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviting, setInviting] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  async function invite(e) {
    e.preventDefault();
    setInviteError('');
    if (!email.trim()) return setInviteError('Enter the email of the person to add');
    setInviting(true);
    try {
      const r = await api(`/projects/${project.id}/members`, { method: 'POST', body: { email } });
      onProjectChange(r.project);
      setEmail('');
      toast('Member added', 'success');
    } catch (err) {
      setInviteError(err.message);
    } finally {
      setInviting(false);
    }
  }

  async function confirmRemove() {
    setRemoving(true);
    try {
      const r = await api(`/projects/${project.id}/members/${toRemove.id}`, { method: 'DELETE' });
      if (toRemove.id === user.id) {
        toast('You left the project', 'success');
        onLeft();
        return;
      }
      onProjectChange(r.project);
      toast('Member removed', 'success');
      setToRemove(null);
    } catch (err) {
      toast(err.message);
    } finally {
      setRemoving(false);
    }
  }

  const leaving = toRemove && toRemove.id === user.id;

  return (
    <>
      <Modal title={`Members (${project.members.length})`} onClose={onClose}>
        <div className="modal-body">
          <ul className="member-list">
            {project.members.map((m) => {
              const isOwnerRow = m.id === project.owner;
              const isMe = m.id === user.id;
              const canRemove = !isOwnerRow && (project.isOwner || isMe);
              return (
                <li key={m.id} className="member-row">
                  <Avatar name={m.name} size="md" />
                  <div className="member-info">
                    <strong>
                      {m.name}{isMe ? ' (you)' : ''}
                      {online.includes(m.id) && <span className="online-dot" title="Online now" aria-label="Online now" />}
                    </strong>
                    <span className="muted small">{m.email}</span>
                  </div>
                  {isOwnerRow && <span className="badge badge-owner">Owner</span>}
                  {canRemove && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setToRemove(m)}>
                      {isMe ? 'Leave' : 'Remove'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {project.isOwner && (
            <>
              <form className="invite-form" onSubmit={invite} noValidate>
                <input
                  type="email"
                  value={email}
                  placeholder="Add a member by email"
                  aria-label="Email of the person to add"
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={inviting}>{inviting ? 'Adding…' : 'Add member'}</button>
              </form>
              <p className="form-error" role="alert">{inviteError}</p>
              <p className="muted small">They need a TaskFlow account first.</p>
            </>
          )}
        </div>
      </Modal>

      {toRemove && (
        <ConfirmDialog
          title={leaving ? 'Leave project?' : 'Remove member?'}
          message={leaving
            ? `You will lose access to "${project.name}". Tasks assigned to you will become unassigned.`
            : `${toRemove.name} will lose access to "${project.name}". Their tasks will become unassigned.`}
          confirmText={leaving ? 'Leave' : 'Remove'}
          busy={removing}
          onConfirm={confirmRemove}
          onCancel={() => !removing && setToRemove(null)}
        />
      )}
    </>
  );
}
