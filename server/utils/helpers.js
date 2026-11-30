const mongoose = require('mongoose');

exports.isId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v);
exports.qs = (v) => (typeof v === 'string' ? v : '');
exports.isStr = (v) => typeof v === 'string';

exports.parseLimit = (v, def = 30, max = 100) => {
  const n = parseInt(v, 10);
  if (isNaN(n) || n < 1) return def;
  return Math.min(n, max);
};

exports.userShort = (u) =>
  u && u._id
    ? { id: u._id, name: u.name, email: u.email }
    : u
      ? { id: u, name: 'Unknown user', email: '' } // not populated
      : null;

exports.taskJSON = (t) => ({
  id: t._id,
  project: t.project,
  title: t.title,
  description: t.description,
  status: t.status,
  priority: t.priority,
  dueDate: t.dueDate,
  order: t.order,
  assignee: t.assignee ? exports.userShort(t.assignee) : null,
  createdBy: exports.userShort(t.createdBy),
  commentCount: t.commentCount,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

exports.commentJSON = (c) => ({
  id: c._id,
  task: c.task,
  project: c.project,
  text: c.text,
  createdAt: c.createdAt,
  author: exports.userShort(c.author),
});

exports.projectJSON = (p, meId) => ({
  id: p._id,
  name: p.name,
  description: p.description,
  owner: p.owner && p.owner._id ? p.owner._id : p.owner,
  isOwner: String(p.owner && p.owner._id ? p.owner._id : p.owner) === String(meId),
  members: p.members.map(exports.userShort),
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

// Validates a task field set. Returns { error } or { data } (only the fields that were sent).
exports.validateTaskFields = (body, { partial }) => {
  const { STATUSES, PRIORITIES } = require('../models/Task');
  const data = {};
  const b = body || {};

  if (b.title !== undefined || !partial) {
    if (!exports.isStr(b.title) || !b.title.trim() || b.title.trim().length > 120) {
      return { error: 'Title is required (max 120 characters)' };
    }
    data.title = b.title.trim();
  }
  if (b.description !== undefined) {
    if (!exports.isStr(b.description) || b.description.trim().length > 2000) {
      return { error: 'Description can be at most 2000 characters' };
    }
    data.description = b.description.trim();
  }
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return { error: 'Status must be one of: ' + STATUSES.join(', ') };
    data.status = b.status;
  }
  if (b.priority !== undefined) {
    if (!PRIORITIES.includes(b.priority)) return { error: 'Priority must be one of: ' + PRIORITIES.join(', ') };
    data.priority = b.priority;
  }
  if (b.assignee !== undefined) {
    if (b.assignee !== null && b.assignee !== '' && !exports.isId(b.assignee)) {
      return { error: 'Invalid assignee' };
    }
    data.assignee = b.assignee || null;
  }
  if (b.dueDate !== undefined) {
    if (b.dueDate === null || b.dueDate === '') {
      data.dueDate = null;
    } else {
      const d = new Date(b.dueDate);
      if (!exports.isStr(b.dueDate) || isNaN(d.getTime())) return { error: 'Due date is not a valid date' };
      data.dueDate = d;
    }
  }
  return { data };
};
