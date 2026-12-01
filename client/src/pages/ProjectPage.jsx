import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket, useSocketEvents } from '../context/SocketContext.jsx';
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
  const { socket, connected } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState(null);

  const [query, setQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [taskModal, setTaskModal] = useState(null); // { mode: 'create', status } | { mode: 'edit', task }
  const [membersOpen, setMembersOpen] = useState(false);
  const [online, setOnline] = useState([]); // ids of members who have this board open right now

  const moveSeq = useRef(0); // lets a newer drag win over an older, slower response
  const dragging = useRef(false); // a card is being dragged right now
  const inflight = useRef(0); // moves we have sent but the server has not answered yet
  const stale = useRef(false); // a live change arrived while we were busy; reload once we are idle
  const projectRef = useRef(null);
  projectRef.current = project;

  // Cards that just changed glow briefly. flash[taskId] is a counter, so the glow replays if the same card changes again.
  const [flash, setFlash] = useState({});
  const flashSeq = useRef(0);
  const flashTimers = useRef({});
  const flashTask = useCallback((taskId) => {
    if (!taskId) return;
    flashSeq.current += 1;
    const token = flashSeq.current;
    setFlash((f) => ({ ...f, [taskId]: token }));
    clearTimeout(flashTimers.current[taskId]);
    flashTimers.current[taskId] = setTimeout(() => {
      setFlash((f) => { const next = { ...f }; delete next[taskId]; return next; });
    }, 1800);
  }, []);
  useEffect(() => () => Object.values(flashTimers.current).forEach(clearTimeout), []);

  // ----- loading
  useEffect(() => {
    let cancelled = false;
    setProject(null);
    setTasks([]);
    setError(null);
    setQuery('');
    setOnlyMine(false);
    setTaskModal(null);
    setMembersOpen(false);
    setOnline([]);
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

  // The project changed (a member was added or removed, renamed...).
  // isOwner is worked out by the server for whoever made the change, so recompute it for us.
  const applyProject = useCallback((next) => {
    if (!next || next.id !== id) return;
    if (!next.members.some((m) => m.id === user.id)) return; // we were removed; "project:removed" follows
    const fixed = { ...next, isOwner: String(next.owner) === String(user.id) };
    const prev = projectRef.current;
    projectRef.current = fixed;
    setProject(fixed);
    document.title = `${fixed.name} · TaskFlow`;
    // removing a member un-assigns their tasks on the server
    if (prev && fixed.members.length < prev.members.length) reloadTasks();
  }, [id, user.id, reloadTasks]);

  const reloadProject = useCallback(async () => {
    try {
      applyProject((await api(`/projects/${id}`)).project);
    } catch (err) {
      if (err.status === 404) { toast('You no longer have access to this project'); navigate('/'); }
    }
  }, [id, applyProject, toast, navigate]);

  // Live changes from other people are held back while we drag a card or save a move,
  // then we reload the board once, so a card never jumps under the cursor.
  const flushIfIdle = useCallback(() => {
    if (!dragging.current && inflight.current === 0 && stale.current) {
      stale.current = false;
      reloadTasks();
    }
  }, [reloadTasks]);

  const applyRemote = (fn) => {
    if (dragging.current || inflight.current > 0) stale.current = true;
    else fn();
  };

  const setCommentCount = useCallback((taskId, count) => {
    if (typeof count !== 'number') return;
    setTasks((cur) => cur.map((t) => (t.id === taskId && t.commentCount !== count ? { ...t, commentCount: count } : t)));
  }, []);

  // ----- drag and drop: update the screen first, then tell the server
  async function handleMove(taskId, toStatus, toIndex) {
    const seq = ++moveSeq.current;
    inflight.current += 1;
    setTasks((cur) => applyMove(cur, taskId, toStatus, toIndex));
    try {
      const r = await api(`/tasks/${taskId}/move`, { method: 'PUT', body: { status: toStatus, index: toIndex } });
      if (seq === moveSeq.current) setTasks(r.tasks); // the server's version of the whole board
    } catch (err) {
      toast(err.message);
      reloadTasks(); // put the card back where the server has it
    } finally {
      inflight.current -= 1;
      flushIfIdle();
    }
  }

  // ----- live updates (Socket.io)
  // Join this project's room. After a dropped connection, join again and refresh what we missed.
  useEffect(() => {
    if (!socket) return undefined;
    let first = true;
    const join = () => {
      socket.emit('project:join', id, (res) => {
        if (res && res.ok === false) toast(res.message || 'Live updates are not available right now');
      });
      if (!first) { reloadTasks(); reloadProject(); }
      first = false;
    };
    if (socket.connected) join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('project:leave', id);
    };
  }, [socket, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const upsert = (task) => (cur) => (cur.some((t) => t.id === task.id) ? cur.map((t) => (t.id === task.id ? task : t)) : [...cur, task]);

  useSocketEvents({
    'task:created': ({ task }) => { if (task.project === id) applyRemote(() => { setTasks(upsert(task)); flashTask(task.id); }); },
    'task:updated': ({ task }) => { if (task.project === id) applyRemote(() => { setTasks(upsert(task)); flashTask(task.id); }); },
    'board:changed': ({ tasks: all, movedTaskId }) => {
      if (!all.length || all[0].project === id) applyRemote(() => { setTasks(all); flashTask(movedTaskId); });
    },
    'task:deleted': ({ taskId, projectId }) => {
      if (projectId === id) applyRemote(() => setTasks((cur) => cur.filter((t) => t.id !== taskId)));
    },
    'comment:created': ({ taskId, commentCount }) => setCommentCount(taskId, commentCount),
    'comment:deleted': ({ taskId, commentCount }) => setCommentCount(taskId, commentCount),
    'project:updated': ({ project: p }) => applyProject(p),
    'project:deleted': ({ projectId }) => {
      if (projectId === id) { toast('This project was deleted by its owner'); navigate('/'); }
    },
    'project:removed': ({ projectId }) => {
      if (projectId === id) { toast('You were removed from this project'); navigate('/'); }
    },
    'presence:update': ({ projectId, online: ids }) => { if (projectId === id) setOnline(ids); },
  });

  // Opened from a notification: /projects/:id?task=<taskId>
  const wantedTask = searchParams.get('task');
  useEffect(() => {
    if (!wantedTask || !project || project.id !== id) return;
    const t = tasks.find((x) => x.id === wantedTask);
    if (t) setTaskModal({ mode: 'edit', task: t, rev: 0 });
    else toast('That task no longer exists');
    setSearchParams({}, { replace: true });
  }, [wantedTask, project, tasks, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The task open in the dialog was deleted by someone else
  useEffect(() => {
    if (!taskModal || taskModal.mode !== 'edit' || !project || project.id !== id) return;
    if (!tasks.some((t) => t.id === taskModal.task.id)) {
      setTaskModal(null);
      toast('This task was deleted by someone else');
    }
  }, [tasks, taskModal, project, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- create / edit / delete from the task dialog
  function handleSaved(task, kind) {
    setTasks((cur) => (kind === 'created' ? [...cur, task] : cur.map((t) => (t.id === task.id ? task : t))));
    setTaskModal(null);
    flashTask(task.id);
    toast(kind === 'created' ? 'Task created' : 'Task updated', 'success');
  }

  function handleDeleted(taskId) {
    setTasks((cur) => cur.filter((t) => t.id !== taskId));
    setTaskModal(null);
    toast('Task deleted', 'success');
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
        <div className="page-head-side">
          <span
            className={`live-pill${connected ? ' on' : ''}`}
            title={connected ? project.members.filter((m) => online.includes(m.id)).map((m) => m.name).join(', ') : 'Trying to reconnect. Your changes are still saved.'}
          >
            <span className="live-dot" aria-hidden="true" />
            {connected ? (online.length > 1 ? `Live · ${online.length} online` : 'Live') : 'Connecting…'}
          </span>
          <button type="button" className="members-btn" onClick={() => setMembersOpen(true)} aria-label={`Members, ${project.members.length}`}>
            <span className="avatar-stack">
              {shown.map((m) => <Avatar key={m.id} name={m.name} size="sm" title="" />)}
              {extra > 0 && <span className="avatar avatar-sm avatar-more">+{extra}</span>}
            </span>
            <span>Members</span>
          </button>
        </div>
      </div>

      <div className="board-bar">
        <div className="board-progress">
          <div className="progress-label">
            <span>{total ? `${done} of ${total} tasks done` : 'No tasks yet'}</span>
            {total > 0 && <span>{pct}%</span>}
          </div>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Completed tasks">
            <div className={`progress-bar${total > 0 && pct === 100 ? ' complete' : ''}`} style={{ width: `${pct}%` }} />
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
        flash={flash}
        onMove={handleMove}
        onDragStart={() => { dragging.current = true; }}
        onDragEnd={() => { dragging.current = false; flushIfIdle(); }}
        onOpen={(task) => setTaskModal({ mode: 'edit', task, rev: 0 })}
        onAdd={(status) => setTaskModal({ mode: 'create', status })}
      />

      {taskModal && (
        <TaskModal
          key={`${taskModal.task ? taskModal.task.id : 'new'}:${taskModal.rev || 0}`}
          mode={taskModal.mode}
          task={taskModal.task}
          latest={taskModal.task ? tasks.find((t) => t.id === taskModal.task.id) : null}
          onLoadLatest={() => setTaskModal((m) => ({ ...m, task: tasks.find((t) => t.id === m.task.id) || m.task, rev: (m.rev || 0) + 1 }))}
          onCommentCount={setCommentCount}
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
          online={online}
          onProjectChange={applyProject}
          onLeft={() => navigate('/')}
          onClose={() => setMembersOpen(false)}
        />
      )}
    </>
  );
}
