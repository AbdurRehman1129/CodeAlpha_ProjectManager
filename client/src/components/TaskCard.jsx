import Avatar from './Avatar.jsx';
import { PRIORITIES, dueInfo } from '../utils.js';

// One card on the board. `provided` and `snapshot` come from <Draggable>.
export default function TaskCard({ task, provided, snapshot, onOpen, flash }) {
  const due = dueInfo(task.dueDate, task.status);
  const priority = PRIORITIES.find((p) => p.key === task.priority);

  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      className={`task-card prio-${task.priority}${snapshot.isDragging ? ' dragging' : ''}${flash ? (flash % 2 ? ' flash-a' : ' flash-b') : ''}`}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(task); }}
      aria-label={`${task.title}. ${priority ? priority.label : ''} priority. Press Enter to open, Space to pick up and move.`}
    >
      <p className="task-title">{task.title}</p>

      <div className="task-meta">
        <div className="task-tags">
          <span className={`tag tag-${task.priority}`}>{priority ? priority.label : task.priority}</span>
          {due && <span className={`tag tag-due ${due.tone}`} title={due.hint}>{due.label}</span>}
        </div>
        <div className="task-side">
          {task.commentCount > 0 && (
            <span className="task-comments" title={`${task.commentCount} comment${task.commentCount === 1 ? '' : 's'}`}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.7-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z" /></svg>
              {task.commentCount}
            </span>
          )}
          {task.assignee
            ? <Avatar name={task.assignee.name} size="sm" title={`Assigned to ${task.assignee.name}`} />
            : <span className="avatar avatar-sm avatar-empty" title="Unassigned" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
