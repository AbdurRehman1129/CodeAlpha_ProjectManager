const express = require('express');
const Comment = require('../models/Comment');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { protect } = require('../middleware/auth');
const realtime = require('../utils/realtime');
const { isId } = require('../utils/helpers');

const router = express.Router();
router.use(protect);

// DELETE /api/comments/:id   (the author, or the project owner)
router.delete('/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: 'Comment not found' });
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });

    const project = await Project.findOne({ _id: comment.project, members: req.user._id });
    if (!project) return res.status(404).json({ message: 'Comment not found' });

    const me = String(req.user._id);
    if (String(comment.author) !== me && String(project.owner) !== me) {
      return res.status(403).json({ message: 'You cannot delete this comment' });
    }

    await Comment.deleteOne({ _id: comment._id });
    const task = await Task.findOneAndUpdate(
      { _id: comment.task, commentCount: { $gt: 0 } },
      { $inc: { commentCount: -1 } },
      { new: true }
    ).select('commentCount');
    const commentCount = task ? task.commentCount : 0;

    realtime.toProject(comment.project, 'comment:deleted', {
      commentId: String(comment._id),
      taskId: String(comment.task),
      commentCount,
    });
    res.json({ message: 'Comment deleted', commentCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
