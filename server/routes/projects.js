const express = require('express');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { notify } = require('../utils/notify');
const realtime = require('../utils/realtime');
const { isId, isStr, projectJSON, taskJSON, validateTaskFields } = require('../utils/helpers');

const router = express.Router();
router.use(protect);

const MEMBER_FIELDS = 'name email';

// Loads the project and checks that the logged-in user is a member.
// Non-members get 404 so they can't even tell a project exists.
async function loadProject(req, res, next) {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: 'Project not found' });
    const project = await Project.findOne({ _id: req.params.id, members: req.user._id });
    if (!project) return res.status(404).json({ message: 'Project not found' });
    req.project = project;
    next();
  } catch (err) {
    next(err);
  }
}

function ownerOnly(req, res, next) {
  if (String(req.project.owner) !== String(req.user._id)) {
    return res.status(403).json({ message: 'Only the project owner can do this' });
  }
  next();
}

const populated = (id) => Project.findById(id).populate('members', MEMBER_FIELDS);

// POST /api/projects
router.post('/', async (req, res, next) => {
  try {
    const { name, description } = req.body || {};
    if (!isStr(name) || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({ message: 'Project name is required (max 60 characters)' });
    }
    if (description !== undefined && (!isStr(description) || description.trim().length > 300)) {
      return res.status(400).json({ message: 'Description can be at most 300 characters' });
    }
    const project = await Project.create({
      name: name.trim(),
      description: (description || '').trim(),
      owner: req.user._id,
      members: [req.user._id],
    });
    res.status(201).json({ project: projectJSON(await populated(project._id), req.user._id) });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects  -> my projects with task counts
router.get('/', async (req, res, next) => {
  try {
    const projects = await Project.find({ members: req.user._id })
      .sort({ updatedAt: -1 })
      .populate('members', MEMBER_FIELDS);

    const counts = await Task.aggregate([
      { $match: { project: { $in: projects.map((p) => p._id) } } },
      { $group: { _id: { project: '$project', status: '$status' }, n: { $sum: 1 } } },
    ]);
    const stats = {};
    counts.forEach((c) => {
      const key = String(c._id.project);
      stats[key] = stats[key] || { todo: 0, 'in-progress': 0, done: 0 };
      stats[key][c._id.status] = c.n;
    });

    res.json({
      projects: projects.map((p) => ({
        ...projectJSON(p, req.user._id),
        stats: stats[String(p._id)] || { todo: 0, 'in-progress': 0, done: 0 },
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id
router.get('/:id', loadProject, async (req, res, next) => {
  try {
    res.json({ project: projectJSON(await populated(req.project._id), req.user._id) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id   (owner)
router.put('/:id', loadProject, ownerOnly, async (req, res, next) => {
  try {
    const { name, description } = req.body || {};
    const updates = {};
    if (name !== undefined) {
      if (!isStr(name) || !name.trim() || name.trim().length > 60) {
        return res.status(400).json({ message: 'Project name is required (max 60 characters)' });
      }
      updates.name = name.trim();
    }
    if (description !== undefined) {
      if (!isStr(description) || description.trim().length > 300) {
        return res.status(400).json({ message: 'Description can be at most 300 characters' });
      }
      updates.description = description.trim();
    }
    if (!Object.keys(updates).length) return res.status(400).json({ message: 'Nothing to update' });

    await Project.updateOne({ _id: req.project._id }, updates);
    const project = projectJSON(await populated(req.project._id), req.user._id);
    realtime.toProject(req.project._id, 'project:updated', { project });
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id   (owner) - removes its tasks, comments and notifications too
router.delete('/:id', loadProject, ownerOnly, async (req, res, next) => {
  try {
    const id = req.project._id;
    await Promise.all([
      Task.deleteMany({ project: id }),
      Comment.deleteMany({ project: id }),
      Notification.deleteMany({ project: id }),
      Project.deleteOne({ _id: id }),
    ]);
    realtime.toProject(id, 'project:deleted', { projectId: String(id) });
    realtime.closeProjectRoom(id);
    res.json({ message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/members   { email }   (owner)
router.post('/:id/members', loadProject, ownerOnly, async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!isStr(email) || !email.trim()) return res.status(400).json({ message: 'Email is required' });

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select(MEMBER_FIELDS);
    if (!user) return res.status(404).json({ message: 'No user found with that email. They need to sign up first.' });
    if (req.project.members.some((m) => m.equals(user._id))) {
      return res.status(409).json({ message: 'That person is already a member' });
    }

    await Project.updateOne({ _id: req.project._id }, { $addToSet: { members: user._id } });
    await notify({
      users: [user._id],
      actor: req.user._id,
      type: 'added_to_project',
      message: `${req.user.name} added you to the project "${req.project.name}"`,
      project: req.project._id,
    });

    const project = projectJSON(await populated(req.project._id), req.user._id);
    realtime.toProject(req.project._id, 'project:updated', { project });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id/members/:userId   (owner removes anyone else, members can remove themselves)
router.delete('/:id/members/:userId', loadProject, async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (!isId(userId)) return res.status(404).json({ message: 'Member not found' });
    const isSelf = String(userId) === String(req.user._id);
    const isOwner = String(req.project.owner) === String(req.user._id);

    if (String(userId) === String(req.project.owner)) {
      return res.status(400).json({ message: 'The owner cannot be removed. Delete the project instead.' });
    }
    if (!isSelf && !isOwner) {
      return res.status(403).json({ message: 'Only the project owner can remove other members' });
    }
    if (!req.project.members.some((m) => String(m) === String(userId))) {
      return res.status(404).json({ message: 'Member not found' });
    }

    await Project.updateOne({ _id: req.project._id }, { $pull: { members: userId } });
    await Task.updateMany({ project: req.project._id, assignee: userId }, { $set: { assignee: null } });

    const project = projectJSON(await populated(req.project._id), req.user._id);
    realtime.toProject(req.project._id, 'project:updated', { project });
    realtime.toUsers([userId], 'project:removed', { projectId: String(req.project._id) });
    // stop sending this person the project's live events straight away
    await realtime.removeUserFromProject(userId, req.project._id);
    res.json({ message: isSelf ? 'You left the project' : 'Member removed', project });
  } catch (err) {
    next(err);
  }
});

// ----- tasks of a project -----

// GET /api/projects/:id/tasks   (optional ?assignee=me)
router.get('/:id/tasks', loadProject, async (req, res, next) => {
  try {
    const filter = { project: req.project._id };
    if (req.query.assignee === 'me') filter.assignee = req.user._id;
    const tasks = await Task.find(filter)
      .sort({ order: 1, _id: 1 })
      .populate('assignee', MEMBER_FIELDS)
      .populate('createdBy', MEMBER_FIELDS);
    res.json({ tasks: tasks.map(taskJSON) });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/tasks
router.post('/:id/tasks', loadProject, async (req, res, next) => {
  try {
    const { error, data } = validateTaskFields(req.body, { partial: false });
    if (error) return res.status(400).json({ message: error });

    if (data.assignee && !req.project.members.some((m) => String(m) === String(data.assignee))) {
      return res.status(400).json({ message: 'You can only assign tasks to project members' });
    }

    const status = data.status || 'todo';
    const last = await Task.findOne({ project: req.project._id, status }).sort({ order: -1 }).select('order');
    const task = await Task.create({
      ...data,
      status,
      project: req.project._id,
      createdBy: req.user._id,
      order: last ? last.order + 1 : 0,
    });
    await task.populate([{ path: 'assignee', select: MEMBER_FIELDS }, { path: 'createdBy', select: MEMBER_FIELDS }]);

    if (task.assignee) {
      await notify({
        users: [task.assignee._id],
        actor: req.user._id,
        type: 'task_assigned',
        message: `${req.user.name} assigned you "${task.title}" in "${req.project.name}"`,
        project: req.project._id,
        task: task._id,
      });
    }
    await Project.updateOne({ _id: req.project._id }, { $set: { updatedAt: new Date() } });

    const json = taskJSON(task);
    realtime.toProject(req.project._id, 'task:created', { task: json });
    res.status(201).json({ task: json });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
