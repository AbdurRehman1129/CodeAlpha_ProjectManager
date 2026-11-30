import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket, useSocketEvents } from '../context/SocketContext.jsx';
import ProjectCard from '../components/ProjectCard.jsx';
import CreateProjectModal from '../components/CreateProjectModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'owned', label: 'Owned by me' },
  { key: 'shared', label: 'Shared with me' },
];

const EMPTY_STATS = { todo: 0, 'in-progress': 0, done: 0 };

export default function Projects() {
  const { user } = useAuth();
  const toast = useToast();
  const [projects, setProjects] = useState(null); // null = still loading
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { document.title = 'Projects · TaskFlow'; }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      setProjects((await api('/projects')).projects);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Live: someone adds you to a project, or removes you from one
  useSocketEvents({
    notification: (n) => { if (n.type === 'added_to_project') load(); },
    'project:removed': () => load(),
  });

  // Back online after a dropped connection: refresh the list
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return undefined;
    let first = true;
    if (socket.connected) first = false;
    const onConnect = () => { if (first) { first = false; return; } load(); };
    socket.on('connect', onConnect);
    return () => socket.off('connect', onConnect);
  }, [socket, load]);

  const visible = useMemo(() => {
    if (!projects) return [];
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'owned' && !p.isOwner) return false;
      if (filter === 'shared' && p.isOwner) return false;
      return !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [projects, query, filter]);

  function handleCreated(project) {
    // The create endpoint has no task counts yet, so start them at zero
    setProjects((list) => [{ ...project, stats: EMPTY_STATS }, ...(list || [])]);
    setCreating(false);
    toast(`Project "${project.name}" created`, 'success');
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/projects/${toDelete.id}`, { method: 'DELETE' });
      setProjects((list) => list.filter((p) => p.id !== toDelete.id));
      toast('Project deleted', 'success');
      setToDelete(null);
    } catch (err) {
      toast(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const firstName = user.name.split(' ')[0];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Your projects</h1>
          <p className="muted">
            {projects
              ? projects.length
                ? `Hi ${firstName}, you are in ${projects.length} project${projects.length === 1 ? '' : 's'}.`
                : `Hi ${firstName}, let's get started.`
              : 'Loading…'}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <span aria-hidden="true">+</span> New project
        </button>
      </div>

      {projects && projects.length > 0 && (
        <div className="toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search projects…"
            aria-label="Search projects"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="segmented" role="tablist" aria-label="Filter projects">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                className={filter === f.key ? 'active' : ''}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="card state-card" role="alert">
          <p>Could not load your projects. {error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>Try again</button>
        </div>
      )}

      {!error && projects === null && (
        <div className="project-grid" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="card project-card skeleton" />)}
        </div>
      )}

      {projects && projects.length === 0 && (
        <div className="card state-card">
          <h2>No projects yet</h2>
          <p className="muted">Create your first project to start adding tasks and inviting teammates.</p>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>Create a project</button>
        </div>
      )}

      {projects && projects.length > 0 && visible.length === 0 && (
        <div className="card state-card">
          <p className="muted">No projects match your search.</p>
        </div>
      )}

      {visible.length > 0 && (
        <div className="project-grid">
          {visible.map((p) => <ProjectCard key={p.id} project={p} onDelete={setToDelete} />)}
        </div>
      )}

      {creating && <CreateProjectModal onClose={() => setCreating(false)} onCreated={handleCreated} />}

      {toDelete && (
        <ConfirmDialog
          title="Delete project?"
          message={`"${toDelete.name}" and all of its tasks and comments will be permanently deleted for every member.`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => !deleting && setToDelete(null)}
        />
      )}
    </>
  );
}
