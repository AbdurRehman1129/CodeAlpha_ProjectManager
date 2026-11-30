export function timeAgo(date) {
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fullDate(date) {
  return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function hueFrom(text = '') {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/* ---------- Board constants and helpers (Day 11) ---------- */
export const STATUSES = [
  { key: 'todo', label: 'To do' },
  { key: 'in-progress', label: 'In progress' },
  { key: 'done', label: 'Done' },
];

export const PRIORITIES = [
  { key: 'low', label: 'Low' },
  { key: 'medium', label: 'Medium' },
  { key: 'high', label: 'High' },
];

const pad = (n) => String(n).padStart(2, '0');

// The API stores due dates as a date at 00:00 UTC, so always read them back in UTC
// (otherwise people west of UTC would see the day before).
export function toDateInput(date) {
  return date ? new Date(date).toISOString().slice(0, 10) : '';
}

// -> { label: 'Dec 3', tone: '' | 'soon' | 'overdue', hint: 'Due tomorrow' } or null
export function dueInfo(date, status) {
  if (!date) return null;
  const day = toDateInput(date);
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const diff = Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
  const label = new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

  let hint = `Due ${label}`;
  if (diff === 0) hint = 'Due today';
  else if (diff === 1) hint = 'Due tomorrow';
  else if (diff === -1) hint = 'Overdue by 1 day';
  else if (diff < 0) hint = `Overdue by ${-diff} days`;

  let tone = '';
  if (status !== 'done') {
    if (diff < 0) tone = 'overdue';
    else if (diff <= 2) tone = 'soon';
  } else {
    hint = `Was due ${label}`;
  }
  return { label, tone, hint };
}
