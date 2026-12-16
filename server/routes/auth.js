const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const realtime = require('../utils/realtime');
const { isStr, projectJSON } = require('../utils/helpers');

const router = express.Router();

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const authUser = (u) => ({ id: u._id, name: u.name, email: u.email });

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (![name, email, password].every(isStr)) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 50) {
      return res.status(400).json({ message: 'Name must be 2 to 50 characters' });
    }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }
    if (password.length < 6 || password.length > 72) {
      return res.status(400).json({ message: 'Password must be 6 to 72 characters' });
    }
    if (await User.exists({ email: cleanEmail })) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const user = await User.create({ name: cleanName, email: cleanEmail, password });
    res.status(201).json({ token: signToken(user._id), user: authUser(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!isStr(email) || !isStr(password) || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    res.json({ token: signToken(user._id), user: authUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', protect, (req, res) => {
  res.json({ user: authUser(req.user) });
});

// Edit my profile: name and/or email. Changing the email needs the current password.
router.put('/profile', protect, async (req, res, next) => {
  try {
    const { name, email, currentPassword } = req.body || {};
    if (!isStr(name) || !isStr(email)) {
      return res.status(400).json({ message: 'Name and email are required' });
    }
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 50) {
      return res.status(400).json({ message: 'Name must be 2 to 50 characters' });
    }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(401).json({ message: 'User no longer exists' });

    if (cleanEmail !== user.email) {
      if (!isStr(currentPassword) || !(await user.comparePassword(currentPassword))) {
        return res.status(400).json({ message: 'Enter your current password to change your email' });
      }
      if (await User.exists({ email: cleanEmail, _id: { $ne: user._id } })) {
        return res.status(409).json({ message: 'Email already registered' });
      }
      user.email = cleanEmail;
    }
    user.name = cleanName;
    await user.save();
    res.json({ user: authUser(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    next(err);
  }
});

// Change my password
router.put('/password', protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!isStr(currentPassword) || !isStr(newPassword) || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      return res.status(400).json({ message: 'Password must be 6 to 72 characters' });
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(401).json({ message: 'User no longer exists' });
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'New password must be different from the current one' });
    }
    user.password = newPassword; // hashed by the pre-save hook
    await user.save();
    res.json({ message: 'Password updated' });
  } catch (err) {
    next(err);
  }
});

// Permanently delete my account (needs the password).
//  - projects I own are deleted with their tasks, comments and notifications
//  - in projects I only joined: I am removed as a member and my tasks become unassigned
//  - my comments stay (shown as "Unknown user") so other people's discussions keep making sense
router.delete('/account', protect, async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (!isStr(password) || !password) {
      return res.status(400).json({ message: 'Enter your password to delete your account' });
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(401).json({ message: 'User no longer exists' });
    if (!(await user.comparePassword(password))) {
      return res.status(400).json({ message: 'Password is incorrect' });
    }

    const me = user._id;

    // 1. projects I own
    const owned = await Project.find({ owner: me }).select('_id');
    const ownedIds = owned.map((p) => p._id);
    if (ownedIds.length) {
      await Promise.all([
        Task.deleteMany({ project: { $in: ownedIds } }),
        Comment.deleteMany({ project: { $in: ownedIds } }),
        Notification.deleteMany({ project: { $in: ownedIds } }),
        Project.deleteMany({ _id: { $in: ownedIds } }),
      ]);
      ownedIds.forEach((id) => {
        realtime.toProject(id, 'project:deleted', { projectId: String(id) });
        realtime.closeProjectRoom(id);
      });
    }

    // 2. projects I am only a member of
    const joined = await Project.find({ members: me }).select('_id');
    const joinedIds = joined.map((p) => p._id);
    await Promise.all([
      Project.updateMany({ members: me }, { $pull: { members: me } }),
      Task.updateMany({ assignee: me }, { $set: { assignee: null } }),
      Task.updateMany({ createdBy: me }, { $set: { createdBy: null } }),
      Notification.deleteMany({ $or: [{ user: me }, { actor: me }] }),
    ]);
    for (const id of joinedIds) {
      const p = await Project.findById(id).populate('members', 'name email');
      if (p) {
        realtime.toProject(id, 'project:updated', { project: projectJSON(p, null) });
        await realtime.presence(id).catch(() => {});
      }
    }

    // 3. the account itself
    await User.deleteOne({ _id: me });
    realtime.disconnectUser(me);
    res.json({ message: 'Account deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
