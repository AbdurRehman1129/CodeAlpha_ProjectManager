let io = null;

exports.attach = (socketServer) => { io = socketServer; };

// Tell everyone currently viewing a project's board
exports.toProject = (projectId, event, payload, exceptSocketId) => {
  if (!io) return;
  const room = io.to('project:' + projectId);
  (exceptSocketId ? room.except(exceptSocketId) : room).emit(event, payload);
};

// Tell specific users (each user joins their own room when they connect)
exports.toUsers = (userIds, event, payload) => {
  if (!io) return;
  userIds.forEach((id) => io.to('user:' + id).emit(event, payload));
};
