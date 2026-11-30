const express = require('express');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { notificationJSON } = require('../utils/notify');
const { isId, qs, parseLimit } = require('../utils/helpers');

const router = express.Router();
router.use(protect);

// GET /api/notifications?limit=30&before=<id>
router.get('/', async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 30, 100);
    const before = qs(req.query.before);
    const filter = { user: req.user._id };
    if (before) {
      if (!isId(before)) return res.status(400).json({ message: 'Invalid cursor' });
      filter._id = { $lt: before };
    }
    const [items, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ _id: -1 }).limit(limit),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);
    res.json({
      notifications: items.map(notificationJSON),
      unreadCount,
      nextCursor: items.length === limit ? String(items[items.length - 1]._id) : null,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/notifications/read-all   (must be declared before /:id/read)
router.put('/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
    res.json({ unreadCount: 0 });
  } catch (err) {
    next(err);
  }
});

// PUT /api/notifications/:id/read
router.put('/:id/read', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: 'Notification not found' });
    const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: { read: true } });
    if (!n) return res.status(404).json({ message: 'Notification not found' });
    const unreadCount = await Notification.countDocuments({ user: req.user._id, read: false });
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
