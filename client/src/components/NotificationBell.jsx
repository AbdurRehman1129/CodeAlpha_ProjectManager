import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useSocket, useSocketEvents } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fullDate, timeAgo } from '../utils.js';

const PAGE = 15;

const ICONS = {
  added_to_project: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  task_assigned: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  comment: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.7-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z',
};

// Bell in the navbar: unread badge, dropdown list, live updates through the socket.
export default function NotificationBell() {
  const navigate = useNavigate();
  const toast = useToast();
  const { socket } = useSocket();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [ringing, setRinging] = useState(false);
  const ringTimer = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => () => clearTimeout(ringTimer.current), []);

  const load = useCallback(async () => {
    try {
      const r = await api(`/notifications?limit=${PAGE}`);
      setItems(r.notifications);
      setUnread(r.unreadCount);
      setCursor(r.nextCursor);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // After a dropped connection we may have missed some, so fetch again once we are back
  useEffect(() => {
    if (!socket) return undefined;
    let first = true;
    const onConnect = () => { if (first) { first = false; return; } load(); };
    if (socket.connected) first = false;
    socket.on('connect', onConnect);
    return () => socket.off('connect', onConnect);
  }, [socket, load]);

  // A new notification arrives live
  useSocketEvents({
    notification: (n) => {
      setItems((cur) => (cur.some((x) => x.id === n.id) ? cur : [n, ...cur]));
      setUnread((u) => u + 1);
      toast(n.message, 'info');
      setRinging(true); // shake the bell for a moment
      clearTimeout(ringTimer.current);
      ringTimer.current = setTimeout(() => setRinging(false), 1000);
    },
  });

  // Close on outside click or Esc
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function openItem(n) {
    setOpen(false);
    if (!n.read) {
      setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      api(`/notifications/${n.id}/read`, { method: 'PUT' }).then((r) => setUnread(r.unreadCount)).catch(() => {});
    }
    if (n.project) navigate(`/projects/${n.project}${n.task ? `?task=${n.task}` : ''}`);
  }

  async function markAll() {
    setItems((cur) => cur.map((x) => ({ ...x, read: true })));
    setUnread(0);
    try { await api('/notifications/read-all', { method: 'PUT' }); } catch (err) { toast(err.message); load(); }
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await api(`/notifications?limit=${PAGE}&before=${cursor}`);
      setItems((cur) => [...cur, ...r.notifications.filter((n) => !cur.some((x) => x.id === n.id))]);
      setCursor(r.nextCursor);
    } catch (err) {
      toast(err.message);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`icon-btn bell-btn${ringing ? ' ring' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && <span key={unread} className="bell-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div className="bell-menu card" role="region" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            <button type="button" className="link-btn" onClick={markAll} disabled={!unread}>Mark all as read</button>
          </div>

          <div className="bell-list">
            {loading && <p className="bell-empty muted">Loading…</p>}
            {!loading && failed && (
              <p className="bell-empty muted">Could not load notifications. <button type="button" className="link-btn" onClick={load}>Retry</button></p>
            )}
            {!loading && !failed && items.length === 0 && <p className="bell-empty muted">You're all caught up.</p>}

            {items.map((n) => (
              <button type="button" key={n.id} className={`bell-item${n.read ? '' : ' unread'}`} onClick={() => openItem(n)}>
                <span className={`bell-icon bell-${n.type}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[n.type] || ICONS.comment} /></svg>
                </span>
                <span className="bell-text">
                  <span className="bell-msg">{n.message}</span>
                  <span className="muted small" title={fullDate(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                </span>
                {!n.read && <span className="bell-dot" aria-label="Unread" />}
              </button>
            ))}

            {cursor && (
              <button type="button" className="btn btn-ghost btn-sm bell-more" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Load older'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
