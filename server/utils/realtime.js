const { AsyncLocalStorage } = require('async_hooks');

let io = null;
const als = new AsyncLocalStorage();

exports.attach = (socketServer) => { io = socketServer; };

// Express middleware (add it AFTER express.json()).
// The browser sends its socket id in an X-Socket-Id header. We remember it for the whole request,
// so live events skip the tab that made the change (that tab already updated itself).
exports.requestContext = (req, res, next) => {
  als.run({ socketId: req.get('x-socket-id') || null }, next);
};

const actorSocket = () => {
  const store = als.getStore();
  return store && store.socketId ? store.socketId : undefined;
};

const send = (room, event, payload, exceptSocketId) => {
  const target = io.to(room);
  (exceptSocketId ? target.except(exceptSocketId) : target).emit(event, payload);
};

// Tell everyone currently viewing a project's board
exports.toProject = (projectId, event, payload, exceptSocketId = actorSocket()) => {
  if (!io) return;
  send('project:' + projectId, event, payload, exceptSocketId);
};

// Tell specific users (each user joins their own room when they connect)
exports.toUsers = (userIds, event, payload, exceptSocketId = actorSocket()) => {
  if (!io) return;
  userIds.forEach((id) => send('user:' + id, event, payload, exceptSocketId));
};

// Who is looking at this project right now (unique user ids, a person with 2 tabs counts once)
exports.presence = async (projectId) => {
  if (!io) return;
  const room = 'project:' + projectId;
  const sockets = await io.in(room).fetchSockets();
  const online = [...new Set(sockets.map((s) => s.data.userId).filter(Boolean))];
  io.to(room).emit('presence:update', { projectId: String(projectId), online });
};

// A member was removed: take all their tabs out of the project room
exports.removeUserFromProject = async (userId, projectId) => {
  if (!io) return;
  io.in('user:' + userId).socketsLeave('project:' + projectId);
  await exports.presence(projectId).catch(() => {});
};

// The project was deleted: empty its room
exports.closeProjectRoom = (projectId) => {
  if (!io) return;
  io.in('project:' + projectId).socketsLeave('project:' + projectId);
};

// The account was deleted: close every open tab / socket of that user
exports.disconnectUser = (userId) => {
  if (!io) return;
  io.in('user:' + userId).disconnectSockets(true);
};
