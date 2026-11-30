const Notification = require('../models/Notification');
const realtime = require('./realtime');

// Creates one notification per recipient (never for the person who did the action)
exports.notify = async ({ users, actor, type, message, project, task }) => {
  const ids = [...new Set(users.filter(Boolean).map(String))].filter((id) => id !== String(actor));
  if (!ids.length) return [];

  const docs = await Notification.insertMany(
    ids.map((user) => ({ user, actor, type, message, project, task }))
  );
  docs.forEach((n) => realtime.toUsers([n.user], 'notification', exports.notificationJSON(n)));
  return docs;
};

exports.notificationJSON = (n) => ({
  id: n._id,
  type: n.type,
  message: n.message,
  project: n.project,
  task: n.task,
  read: n.read,
  createdAt: n.createdAt,
});
