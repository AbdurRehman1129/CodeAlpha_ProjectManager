// Allowed browser origins for CORS (REST + Socket.io), from the CLIENT_URL env variable.
// Unset -> any origin is allowed. Trailing slashes are ignored.
const list = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

module.exports = list.length ? list : true;
