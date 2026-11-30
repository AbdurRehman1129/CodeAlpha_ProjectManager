// Run with:  node seed.js
// Creates 3 demo users (password: password123), 2 projects with tasks, comments and notifications.
// Re-running removes the previous demo data first (users whose email ends in @demo.test).
require('dotenv').config();
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const mongoose = require('mongoose');
const User = require('./models/User');
const Project = require('./models/Project');
const Task = require('./models/Task');
const Comment = require('./models/Comment');
const Notification = require('./models/Notification');

const PASSWORD = 'password123';
const day = (n) => new Date(Date.now() + n * 86400000);

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');

    const old = await User.find({ email: /@demo\.test$/ }).select('_id');
    const oldIds = old.map((u) => u._id);
    if (oldIds.length) {
      const oldProjects = await Project.find({ owner: { $in: oldIds } }).select('_id');
      const pids = oldProjects.map((p) => p._id);
      await Promise.all([
        Task.deleteMany({ project: { $in: pids } }),
        Comment.deleteMany({ project: { $in: pids } }),
        Notification.deleteMany({ $or: [{ project: { $in: pids } }, { user: { $in: oldIds } }] }),
        Project.deleteMany({ _id: { $in: pids } }),
      ]);
      await User.deleteMany({ _id: { $in: oldIds } });
    }

    const make = (key, name) => User.create({ name, email: `${key}@demo.test`, password: PASSWORD });
    const ali = await make('ali', 'Ali Khan');
    const sara = await make('sara', 'Sara Ahmed');
    const hamza = await make('hamza', 'Hamza Malik');

    const web = await Project.create({
      name: 'Website Redesign', description: 'New marketing site for the Q1 launch.',
      owner: ali._id, members: [ali._id, sara._id, hamza._id],
    });
    const app = await Project.create({
      name: 'Mobile App Launch', description: 'Ship v1.0 to the app stores.',
      owner: sara._id, members: [sara._id, ali._id],
    });

    const t = async (project, createdBy, status, order, fields) =>
      Task.create({ project: project._id, createdBy: createdBy._id, status, order, ...fields });

    const wireframes = await t(web, ali, 'todo', 0, { title: 'Collect brand assets', description: 'Logos, colours and fonts from the design team.', assignee: sara._id, priority: 'medium', dueDate: day(3) });
    await t(web, ali, 'todo', 1, { title: 'Write homepage copy', assignee: hamza._id, priority: 'high', dueDate: day(5) });
    await t(web, sara, 'todo', 2, { title: 'Audit current site SEO', priority: 'low' });
    const nav = await t(web, ali, 'in-progress', 0, { title: 'Design navigation bar', description: 'Desktop and mobile versions.', assignee: ali._id, priority: 'high', dueDate: day(-1) });
    await t(web, sara, 'in-progress', 1, { title: 'Build pricing page', assignee: sara._id, priority: 'medium', dueDate: day(7) });
    await t(web, ali, 'done', 0, { title: 'Pick a hosting provider', assignee: ali._id, priority: 'low' });
    await t(web, hamza, 'done', 1, { title: 'Set up analytics', assignee: hamza._id, priority: 'medium' });

    await t(app, sara, 'todo', 0, { title: 'Prepare store screenshots', assignee: ali._id, priority: 'medium', dueDate: day(2) });
    await t(app, sara, 'in-progress', 0, { title: 'Fix login crash on Android 12', assignee: sara._id, priority: 'high', dueDate: day(1) });
    await t(app, ali, 'done', 0, { title: 'Write release notes', assignee: ali._id, priority: 'low' });

    const addComment = async (task, author, text) => {
      await Comment.create({ task: task._id, project: task.project, author: author._id, text });
      await Task.updateOne({ _id: task._id }, { $inc: { commentCount: 1 } });
    };
    await addComment(nav, sara, 'Can we keep the logo on the left on mobile too?');
    await addComment(nav, ali, 'Yes, I will use a hamburger menu on the right.');
    await addComment(wireframes, hamza, 'I have the font files, sending them now.');

    await Notification.create([
      { user: ali._id, actor: sara._id, type: 'comment', message: 'Sara Ahmed commented on "Design navigation bar"', project: web._id, task: nav._id },
      { user: ali._id, actor: sara._id, type: 'added_to_project', message: 'Sara Ahmed added you to the project "Mobile App Launch"', project: app._id },
    ]);

    console.log('Created 3 users, 2 projects, 10 tasks.');
    console.log('Demo logins: ali@demo.test, sara@demo.test, hamza@demo.test');
    console.log('Password for all: ' + PASSWORD);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
