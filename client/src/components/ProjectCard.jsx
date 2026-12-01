import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import { fullDate, timeAgo } from '../utils.js';

const MAX_AVATARS = 4;

export default function ProjectCard({ project, onDelete }) {
  const { todo = 0, 'in-progress': doing = 0, done = 0 } = project.stats || {};
  const total = todo + doing + done;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const shown = project.members.slice(0, MAX_AVATARS);
  const extra = project.members.length - shown.length;

  return (
    <article className="card project-card">
      <div className="project-card-top">
        <span className={`badge ${project.isOwner ? 'badge-owner' : ''}`}>{project.isOwner ? 'Owner' : 'Member'}</span>
        {project.isOwner && (
          <button
            type="button"
            className="icon-btn danger project-delete"
            title="Delete project"
            aria-label={`Delete project ${project.name}`}
            onClick={() => onDelete(project)}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /></svg>
          </button>
        )}
      </div>

      <h3 className="project-name">
        <Link to={`/projects/${project.id}`} className="stretched-link">{project.name}</Link>
      </h3>
      <p className={`project-desc${project.description ? '' : ' muted'}`}>
        {project.description || 'No description'}
      </p>

      <div className="progress-wrap">
        <div className="progress-label">
          <span>{total ? `${done} of ${total} tasks done` : 'No tasks yet'}</span>
          {total > 0 && <span>{pct}%</span>}
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Completed tasks"
        >
          <div className={`progress-bar${total > 0 && pct === 100 ? ' complete' : ''}`} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="chips">
        <span className="chip chip-todo">{todo} to do</span>
        <span className="chip chip-doing">{doing} in progress</span>
        <span className="chip chip-done">{done} done</span>
      </div>

      <div className="project-card-foot">
        <div className="avatar-stack" aria-label={`${project.members.length} members`}>
          {shown.map((m) => <Avatar key={m.id} name={m.name} size="sm" />)}
          {extra > 0 && <span className="avatar avatar-sm avatar-more">+{extra}</span>}
        </div>
        <span className="muted small" title={fullDate(project.updatedAt)}>Updated {timeAgo(project.updatedAt)}</span>
      </div>
    </article>
  );
}
