require('dotenv').config();
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const realtime = require('./utils/realtime');
const { initSocket } = require('./socket');

for (const key of ['MONGO_URI', 'JWT_SECRET']) {
  if (!process.env[key]) {
    console.error(`Missing ${key}. Add it to your .env file (or to the host's environment variables).`);
    process.exit(1);
  }
}

const app = express();

// CLIENT_URL = the deployed frontend (e.g. https://taskflow.vercel.app). Comma-separate several.
// Leave it unset to allow any origin (fine for local development).
const allowedOrigins = require('./utils/origins');
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '100kb' }));
// Must come AFTER express.json(): remembers which browser tab sent the request, so live
// events are not echoed back to the tab that made the change.
app.use(realtime.requestContext);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/notifications', require('./routes/notifications'));

app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Serve the built React app (client/dist) once it exists (from Day 10 on)
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
  if (status >= 500) console.error(err);
  const message = status < 500 || process.env.NODE_ENV !== 'production' ? err.message : 'Server error';
  res.status(status).json({ message: message || 'Server error' });
});

const PORT = process.env.PORT || 5000;

// Socket.io shares the same HTTP server (and port) as Express
const server = http.createServer(app);
initSocket(server);

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
