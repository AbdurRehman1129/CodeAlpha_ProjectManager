const express = require('express');
const Task = require('../models/Task');
const Project = require('../models/Project');
const Comment = require('../models/Comment');
const { protect } = require('../middleware/auth');
const { notify } = require('../utils/notify');
const realtime = require('../utils/realtime');
const { isId, isStr, qs, parseLimit, taskJSON, commentJSON, validateTaskFields } = require('../utils/helpers');

const router = express.Router();
router.use(protect);

const USER_FIELDS = 'name email';
const withPeople = (q) => q.populate('assignee', USER_FIELDS).populate('createdBy', USER_FIELDS);

// Loads the task and checks the user is a member of its project (otherwise 404).
async function loadTask(req, res, next) {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: 'Task not found' });
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    const project = await Project.findOne({ _id: task.project, members: req.user._id });
    if (!project) return res.status(404).json({ message: 'Task not found' });
    req.task = task;
    req.project = project;
    next();
  } catch (err) {
    next(err);
  }
}

const isMember = (project, userId) => project.members.some((m) => String(m) === String(userId));

async function endOfColumn(projectId, status) {
  const last = await Task.findOne({ project: projectId, status }).sort({ order: -1 }).select('order');
  return last ? last.order + 1 : 0;
}

// GET /api/tasks/mine?status=todo   -> everything assigned to me, across projects
router.get('/mine', async (req, res, next) => {
  try {
    const filter = { assignee: req.user._id };
    const status = qs(req.query.status);
    if (status) {
      if (!Task.STATUSES.includes(status)) return res.status(400).json({ message: 'Invalid status' });
      filter.status = status;
    }
    const tasks = await Task.find(filter)
      .sort({ _id: -1 })
      .populate('project', 'name')
      .populate('createdBy', USER_FIELDS)
      .limit(200);
    // tasks with a due date first (soonest first), undated ones last
    tasks.sort((a, b) => (a.dueDate && b.dueDate ? a.dueDate - b.dueDate : a.dueDate ? -1 : b.dueDate ? 1 : 0));
    const me = { id: req.user._id, name: req.user.name, email: req.user.email };
    res.json({
      tasks: tasks.map((t) => ({
        ...taskJSON(t),
        assignee: me,
        project: t.project ? { id: t.project._id, name: t.project.name } : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks/:id
router.get('/:id', loadTask, async (req, res, next) => {
  try {
    const task = await withPeople(Task.findById(req.task._id));
    res.json({ task: taskJSON(task) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/tasks/:id   (title, description, status, priority, assignee, dueDate)
router.put('/:id', loadTask, async (req, res, next) => {
  try {
    const { error, data } = validateTaskFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });
    if (!Object.keys(data).length) return res.status(400).json({ message: 'Nothing to update' });

    const task = req.task;
    if (data.assignee && !isMember(req.project, data.assignee)) {
      return res.status(400).json({ message: 'You can only assign tasks to project members' });
    }

    const assigneeChanged =
      data.assignee !== undefined && String(data.assignee || '') !== String(task.assignee || '');

    // moving to another column through a plain update puts the task at the bottom of it
    if (data.status && data.status !== task.status) {
      data.order = await endOfColumn(task.project, data.status);
    }

    Object.assign(task, data);
    await task.save();

    if (assigneeChanged && task.assignee) {
      await notify({
        users: [task.assignee],
        actor: req.user._id,
        type: 'task_assigned',
        message: `${req.user.name} assigned you "${task.title}" in "${req.project.name}"`,
        project: task.project,
        task: task._id,
      });
    }

    const json = taskJSON(await withPeople(Task.findById(task._id)));
    realtime.toProject(task.project, 'task:updated', { task: json });
    res.json({ task: json });
  } catch (err) {
    next(err);
  }
});

// PUT /api/tasks/:id/move   { status, index }   -> drag & drop between / inside columns
router.put('/:id/move', loadTask, async (req, res, next) => {
  try {
    const { status, index } = req.body || {};
    if (!Task.STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be one of: ' + Task.STATUSES.join(', ') });
    }
    if (index !== undefined && !(Number.isInteger(index) && index >= 0)) {
      return res.status(400).json({ message: 'Index must be a whole number (0 or more)' });
    }

    const task = req.task;
    const others = await Task.find({ project: task.project, status, _id: { $ne: task._id } })
      .sort({ order: 1, _id: 1 })
      .select('_id');
    const ids = others.map((t) => t._id);
    ids.splice(Math.min(index === undefined ? ids.length : index, ids.length), 0, task._id);

    await Task.bulkWrite(
      ids.map((id, i) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: String(id) === String(task._id) ? { order: i, status } : { order: i } },
        },
      }))
    );

    const tasks = await withPeople(Task.find({ project: task.project }).sort({ order: 1, _id: 1 }));
    const all = tasks.map(taskJSON);
    const moved = all.find((t) => String(t.id) === String(task._id));
    realtime.toProject(task.project, 'board:changed', { tasks: all, movedTaskId: String(task._id) });
    res.json({ task: moved, tasks: all });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', loadTask, async (req, res, next) => {
  try {
    const task = req.task;
    await Promise.all([Task.deleteOne({ _id: task._id }), Comment.deleteMany({ task: task._id })]);
    realtime.toProject(task.project, 'task:deleted', { taskId: String(task._id), projectId: String(task.project) });
    res.json({ message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks/:id/comments   (oldest first)
router.get('/:id/comments', loadTask, async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 100, 200);
    const comments = await Comment.find({ task: req.task._id })
      .sort({ _id: 1 })
      .limit(limit)
      .populate('author', USER_FIELDS);
    res.json({ comments: comments.map(commentJSON) });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks/:id/comments   { text }
router.post('/:id/comments', loadTask, async (req, res, next) => {
  try {
    const { text } = req.body || {};
    if (!isStr(text) || !text.trim()) return res.status(400).json({ message: 'Comment cannot be empty' });
    if (text.trim().length > 1000) return res.status(400).json({ message: 'Comments can be at most 1000 characters' });

    const task = req.task;
    const comment = await Comment.create({
      task: task._id,
      project: task.project,
      author: req.user._id,
      text: text.trim(),
    });
    const updated = await Task.findByIdAndUpdate(task._id, { $inc: { commentCount: 1 } }, { new: true }).select('commentCount');
    await comment.populate('author', USER_FIELDS);

    await notify({
      users: [task.assignee, task.createdBy],
      actor: req.user._id,
      type: 'comment',
      message: `${req.user.name} commented on "${task.title}"`,
      project: task.project,
      task: task._id,
    });

    const json = commentJSON(comment);
    realtime.toProject(task.project, 'comment:created', { comment: json, taskId: String(task._id), commentCount: updated.commentCount });
    res.status(201).json({ comment: json, commentCount: updated.commentCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
