import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useSocket, useSocketEvents } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from './Avatar.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { fullDate, timeAgo } from '../utils.js';

const MAX = 1000;

// Comment thread of one task. New comments from other members appear live.
// onCount(taskId, count) keeps the comment number on the board card up to date.
export default function TaskComments({ taskId, me, isProjectOwner, onCount }) {
  const toast = useToast();
  const { socket } = useSocket();
  const [comments, setComments] = useState(null); // null = loading
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const bottomRef = useRef(null);
  const scrollNext = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await api(`/tasks/${taskId}/comments`);
      setComments(r.comments);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
      setComments((cur) => cur || []);
    }
  }, [taskId]);

  useEffect(() => { setComments(null); load(); }, [load]);

  // Reload after a dropped connection comes back (we may have missed comments)
  useEffect(() => {
    if (!socket) return undefined;
    let first = true;
    if (socket.connected) first = false;
    const onConnect = () => { if (first) { first = false; return; } load(); };
    socket.on('connect', onConnect);
    return () => socket.off('connect', onConnect);
  }, [socket, load]);

  useSocketEvents({
    'comment:created': ({ comment, taskId: tid, commentCount }) => {
      if (tid !== taskId) return;
      setComments((cur) => (cur && !cur.some((c) => c.id === comment.id) ? [...cur, comment] : cur));
      if (onCount) onCount(tid, commentCount);
    },
    'comment:deleted': ({ commentId, taskId: tid, commentCount }) => {
      if (tid !== taskId) return;
      setComments((cur) => (cur ? cur.filter((c) => c.id !== commentId) : cur));
      if (onCount) onCount(tid, commentCount);
    },
  });

  // After posting our own comment, scroll it into view
  useEffect(() => {
    if (scrollNext.current && bottomRef.current) {
      scrollNext.current = false;
      bottomRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [comments]);

  async function post(e) {
    if (e) e.preventDefault();
    const body = text.trim();
    if (!body || posting) return;
    setPosting(true);
    try {
      const r = await api(`/tasks/${taskId}/comments`, { method: 'POST', body: { text: body } });
      scrollNext.current = true;
      setComments((cur) => (cur && cur.some((c) => c.id === r.comment.id) ? cur : [...(cur || []), r.comment]));
      if (onCount) onCount(taskId, r.commentCount);
      setText('');
    } catch (err) {
      toast(err.message);
    } finally {
      setPosting(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      const r = await api(`/comments/${toDelete.id}`, { method: 'DELETE' });
      setComments((cur) => cur.filter((c) => c.id !== toDelete.id));
      if (onCount) onCount(taskId, r.commentCount);
      setToDelete(null);
    } catch (err) {
      toast(err.message);
      if (err.status === 404) { setToDelete(null); load(); }
    } finally {
      setDeleting(false);
    }
  }

  const count = comments ? comments.length : 0;

  return (
    <section className="comments" aria-label="Comments">
      <h3 className="comments-title">Comments{comments ? <span className="count">{count}</span> : null}</h3>

      {comments === null && <p className="muted small">Loading comments…</p>}
      {loadError && (
        <p className="form-error">Could not load comments. {loadError} <button type="button" className="link-btn" onClick={load}>Retry</button></p>
      )}
      {comments && !loadError && count === 0 && <p className="muted small comments-empty">No comments yet. Start the conversation.</p>}

      {comments && count > 0 && (
        <ul className="comment-list">
          {comments.map((c) => {
            const mine = c.author && c.author.id === me.id;
            return (
              <li key={c.id} className="comment">
                <Avatar name={c.author ? c.author.name : '?'} size="sm" title="" />
                <div className="comment-main">
                  <div className="comment-head">
                    <strong>{c.author ? c.author.name : 'Unknown user'}{mine ? ' (you)' : ''}</strong>
                    <span className="muted small" title={fullDate(c.createdAt)}>{timeAgo(c.createdAt)}</span>
                    {(mine || isProjectOwner) && (
                      <button type="button" className="link-btn comment-del" onClick={() => setToDelete(c)} aria-label="Delete comment">Delete</button>
                    )}
                  </div>
                  <p className="comment-text">{c.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div ref={bottomRef} />

      <form className="comment-form" onSubmit={post}>
        <textarea
          rows={2}
          value={text}
          maxLength={MAX}
          placeholder="Write a comment…  (Ctrl+Enter to send)"
          aria-label="Write a comment"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) post(e); }}
        />
        <div className="comment-form-foot">
          <span className="field-count">{text.length} / {MAX}</span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={posting || !text.trim()}>
            {posting ? 'Posting…' : 'Post comment'}
          </button>
        </div>
      </form>

      {toDelete && (
        <ConfirmDialog
          title="Delete comment?"
          message="This comment will be permanently deleted."
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => !deleting && setToDelete(null)}
        />
      )}
    </section>
  );
}
