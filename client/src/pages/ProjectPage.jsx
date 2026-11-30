import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

// Day 10: project overview + members. The Kanban board replaces the placeholder on Day 11.
export default function ProjectPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState(null);

  const [email, setEmail] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviting, setInviting] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProject(null);
    setError(null);
    Promise.all([api(`/projects/${id}`), api(`/projects/${id}/tasks`)])
      .then(([p, t]) => {
        if (cancelled) return;
        setProject(p.project);
        setTasks(t.tasks);
        document.title = `${p.project.name} · TaskFlow`;
      })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [id]);

  async function invite(e) {
    e.preventDefault();
    setInviteError('');
    if (!email.trim()) return setInviteError('Enter the email of the person to add');
    setInviting(true);
    try {
      const r = await api(`/projects/${id}/members`, { method: 'POST', body: { email } });
      setProject(r.project);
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
      const r = await api(`/projects/${id}/members/${toRemove.id}`, { method: 'DELETE' });
      if (toRemove.id === user.id) {
        toast('You left the project', 'success');
        navigate('/');
        return;
      }
      setProject(r.project);
      toast('Member removed', 'success');
      setToRemove(null);
    } catch (err) {
      toast(err.message);
    } finally {
      setRemoving(false);
    }
  }

  if (error) {
    const notFound = error.status === 404;
    return (
      <div className="card state-card">
        <h1>{notFound ? 'Project not found' : 'Something went wrong'}</h1>
        <p className="muted">
          {notFound ? "It may have been deleted, or you're not a member of it." : error.message}
        </p>
        <Link to="/" className="btn btn-primary">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <div className="page-center"><div className="spinner" role="status" aria-label="Loading" /></div>;

  const count = (status) => tasks.filter((t) => t.status === status).length;
  const isSelfRemoval = toRemove && toRemove.id === user.id;

  return (
    <>
      <Link to="/" className="back-link">← All projects</Link>
      <div className="page-head">
        <div>
          <h1>{project.name}</h1>
          <p className={project.description ? '' : 'muted'}>{project.description || 'No description'}</p>
        </div>
        <span className={`badge ${project.isOwner ? 'badge-owner' : ''}`}>{project.isOwner ? 'You own this project' : 'Member'}</span>
      </div>

      <div className="stat-row">
        <div className="card stat-card"><strong>{count('todo')}</strong><span>To do</span></div>
        <div className="card stat-card"><strong>{count('in-progress')}</strong><span>In progress</span></div>
        <div className="card stat-card"><strong>{count('done')}</strong><span>Done</span></div>
      </div>

      <section className="card members-card" aria-label="Members">
        <h2>Members <span className="muted">({project.members.length})</span></h2>
        <ul className="member-list">
          {project.members.map((m) => {
            const isOwnerRow = m.id === project.owner;
            const isMe = m.id === user.id;
            const canRemove = !isOwnerRow && (project.isOwner || isMe);
            return (
              <li key={m.id} className="member-row">
                <Avatar name={m.name} size="md" />
                <div className="member-info">
                  <strong>{m.name}{isMe ? ' (you)' : ''}</strong>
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
        )}
        {project.isOwner && <p className="form-error" role="alert">{inviteError}</p>}
        {project.isOwner && <p className="muted small">They need a TaskFlow account first.</p>}
      </section>

      <section className="card board-placeholder" aria-label="Task board">
        <h2>Task board</h2>
        <p className="muted">The Kanban board with task cards and drag and drop arrives on Day 11.</p>
      </section>

      {toRemove && (
        <ConfirmDialog
          title={isSelfRemoval ? 'Leave project?' : 'Remove member?'}
          message={isSelfRemoval
            ? `You will lose access to "${project.name}". Tasks assigned to you will become unassigned.`
            : `${toRemove.name} will lose access to "${project.name}". Their tasks will become unassigned.`}
          confirmText={isSelfRemoval ? 'Leave' : 'Remove'}
          busy={removing}
          onConfirm={confirmRemove}
          onCancel={() => !removing && setToRemove(null)}
        />
      )}
    </>
  );
}
