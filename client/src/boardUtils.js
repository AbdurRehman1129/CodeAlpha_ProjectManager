import { STATUSES } from './utils.js';

// { todo: [...], 'in-progress': [...], done: [...] }, each sorted by `order`
export function columnsOf(tasks) {
  const cols = {};
  STATUSES.forEach((s) => { cols[s.key] = []; });
  tasks.forEach((t) => (cols[t.status] || cols.todo).push(t));
  Object.values(cols).forEach((list) => list.sort((a, b) => a.order - b.order));
  return cols;
}

// Moves one task and renumbers the columns, mirroring what PUT /api/tasks/:id/move does on the server.
// toIndex is the position among the destination column's other tasks.
export function applyMove(tasks, taskId, toStatus, toIndex) {
  const cols = columnsOf(tasks);
  let moved = null;
  for (const key of Object.keys(cols)) {
    const i = cols[key].findIndex((t) => t.id === taskId);
    if (i >= 0) { [moved] = cols[key].splice(i, 1); break; }
  }
  if (!moved || !cols[toStatus]) return tasks;
  cols[toStatus].splice(Math.min(toIndex, cols[toStatus].length), 0, { ...moved, status: toStatus });
  return Object.values(cols).flatMap((list) => list.map((t, i) => ({ ...t, order: i })));
}
