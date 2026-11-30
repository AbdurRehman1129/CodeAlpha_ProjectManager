import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Board from '../components/Board.jsx';
import TaskModal from '../components/TaskModal.jsx';
import MembersModal from '../components/MembersModal.jsx';
import { applyMove } from '../boardUtils.js';

const MAX_AVATARS = 4;

export default function ProjectPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState(null);

  const [query, setQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [taskModal, setTaskModal] = useState(null); // { mode: 'create', status } | { mode: 'edit', task }
  const [membersOpen, setMembersOpen] = useState(false);

  const moveSeq = useRef(0); // lets a newer drag win over an older, slower response

  // ----- loading
  useEffect(() => {
    let cancelled = false;
    setProject(null);
    setTasks([]);
    setError(null);
    setQuery('');
    setOnlyMine(false);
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

  const reloadTasks = useCallback(async () => {
    try {
      setTasks((await api(`/projects/${id}/tasks`)).tasks);
    } catch { /* keep what is on screen */ }
  }, [id]);

  // ----- drag and drop: update the screen first, then tell the server
  async function handleMove(taskId, toStatus, toIndex) {
    const seq = ++moveSeq.current;
    setTasks((cur) => applyMove(cur, taskId, toStatus, toIndex));
    try {
      const r = await api(`/tasks/${taskId}/move`, { method: 'PUT', body: { status: toStatus, index: toIndex } });
      if (seq === moveSeq.current) setTasks(r.tasks); // the server's version of the whole board
    } catch (err) {
      toast(err.message);
      reloadTasks(); // put the card back where the server has it
    }
  }

  // ----- create / edit / delete from the task dialog
  function handleSaved(task, kind) {
    setTasks((cur) => (kind === 'created' ? [...cur, task] : cur.map((t) => (t.id === task.id ? task : t))));
    setTaskModal(null);
    toast(kind === 'created' ? 'Task created' : 'Task updated', 'success');
  }

  function handleDeleted(taskId) {
    setTasks((cur) => cur.filter((t) => t.id !== taskId));
    setTaskModal(null);
    toast('Task deleted', 'success');
  }

  // Removing a member un-assigns their tasks on the server, so refresh the board when someone leaves the list
  function handleProjectChange(next) {
    const shrank = project && next.members.length < project.members.length;
    setProject(next);
    if (shrank) reloadTasks();
  }

  // ----- screens for loading and errors
  if (error) {
    const notFound = error.status === 404;
    return (
      <div className="card state-card">
        <h1>{notFound ? 'Project not found' : 'Something went wrong'}</h1>
        <p className="muted">{notFound ? "It may have been deleted, or you're not a member of it." : error.message}</p>
        <Link to="/" className="btn btn-primary">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <div className="page-center"><div className="spinner" role="status" aria-label="Loading" /></div>;

  // ----- filters
  const q = query.trim().toLowerCase();
  const filtering = Boolean(q) || onlyMine;
  const matches = (t) => {
    if (onlyMine && !(t.assignee && t.assignee.id === user.id)) return false;
    return !q || t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q);
  };

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const shown = project.members.slice(0, MAX_AVATARS);
  const extra = project.members.length - shown.length;

  return (
    <>
      <Link to="/" className="back-link">← All projects</Link>

      <div className="page-head">
        <div className="page-head-main">
          <h1>{project.name}</h1>
          <p className={project.description ? '' : 'muted'}>{project.description || 'No description'}</p>
        </div>
        <button type="button" className="members-btn" onClick={() => setMembersOpen(true)} aria-label={`Members, ${project.members.length}`}>
          <span className="avatar-stack">
            {shown.map((m) => <Avatar key={m.id} name={m.name} size="sm" title="" />)}
            {extra > 0 && <span className="avatar avatar-sm avatar-more">+{extra}</span>}
          </span>
          <span>Members</span>
        </button>
      </div>

      <div className="board-bar">
        <div className="board-progress">
          <div className="progress-label">
            <span>{total ? `${done} of ${total} tasks done` : 'No tasks yet'}</span>
            {total > 0 && <span>{pct}%</span>}
          </div>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Completed tasks">
            <div className="progress-bar" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="board-filters">
          <input
            type="search"
            className="search-input"
            placeholder="Search tasks…"
            aria-label="Search tasks"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className={`toggle${onlyMine ? ' on' : ''}`}
            aria-pressed={onlyMine}
            onClick={() => setOnlyMine((v) => !v)}
          >
            My tasks
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setTaskModal({ mode: 'create', status: 'todo' })}>
            <span aria-hidden="true">+</span> New task
          </button>
        </div>
      </div>

      {filtering && (
        <p className="filter-note muted small">
          Showing filtered tasks. Dragging is paused while a filter is on.{' '}
          <button type="button" className="link-btn" onClick={() => { setQuery(''); setOnlyMine(false); }}>Clear filters</button>
        </p>
      )}

      <Board
        tasks={tasks}
        matches={matches}
        filtering={filtering}
        onMove={handleMove}
        onOpen={(task) => setTaskModal({ mode: 'edit', task })}
        onAdd={(status) => setTaskModal({ mode: 'create', status })}
      />

      {taskModal && (
        <TaskModal
          key={taskModal.task ? taskModal.task.id : 'new'}
          mode={taskModal.mode}
          task={taskModal.task}
          defaultStatus={taskModal.status}
          project={project}
          me={user}
          onClose={() => setTaskModal(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}

      {membersOpen && (
        <MembersModal
          project={project}
          user={user}
          onProjectChange={handleProjectChange}
          onLeft={() => navigate('/')}
          onClose={() => setMembersOpen(false)}
        />
      )}
    </>
  );
}
