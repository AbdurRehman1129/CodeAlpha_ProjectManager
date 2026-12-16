const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Project = require('./models/Project');
const realtime = require('./utils/realtime');
const { isId } = require('./utils/helpers');

// Rooms:
//   user:<userId>        every tab of one person (notifications, "you were removed")
//   project:<projectId>  everyone with that project's board open (task / comment / member events)
exports.initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: { origin: require('./utils/origins') }, // the JWT is sent in the handshake, not in cookies
  });
  realtime.attach(io);

  // Only logged-in users can connect
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('unauthorized'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('name email');
      if (!user) return next(new Error('unauthorized'));
      socket.user = user;
      socket.data.userId = String(user._id);
      next();
    } catch (err) {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('user:' + socket.data.userId);

    // Client asks to receive live events of one project. Members only.
    socket.on('project:join', async (projectId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (!isId(projectId)) return reply({ ok: false, message: 'Project not found' });
        const isMember = await Project.exists({ _id: projectId, members: socket.user._id });
        if (!isMember) return reply({ ok: false, message: 'Project not found' });
        await socket.join('project:' + projectId);
        reply({ ok: true });
        await realtime.presence(projectId);
      } catch (err) {
        reply({ ok: false, message: 'Could not join the project' });
      }
    });

    socket.on('project:leave', async (projectId) => {
      try {
        if (!isId(projectId)) return;
        await socket.leave('project:' + projectId);
        await realtime.presence(projectId);
      } catch (err) { /* ignore */ }
    });

    // The socket is already out of its rooms by the time "disconnect" fires, so remember them first
    let projectRooms = [];
    socket.on('disconnecting', () => {
      projectRooms = [...socket.rooms].filter((r) => r.startsWith('project:'));
    });
    socket.on('disconnect', () => {
      projectRooms.forEach((r) => realtime.presence(r.slice('project:'.length)).catch(() => {}));
    });
  });

  return io;
};
