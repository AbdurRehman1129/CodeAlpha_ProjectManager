# TaskFlow — Project Management Tool

> CodeAlpha Full Stack Development Internship · **Task 3**

TaskFlow is a collaborative project management app. Create projects, invite teammates, plan work on a Kanban board, discuss tasks in comment threads, and watch everything update **live** across every open browser.

**Live demo:** _add your deployed link here_ · **Demo login:** `ali@demo.test` / `password123` (after running `npm run seed`)

## Features

- **Authentication**: register / login with JWT and bcrypt-hashed passwords
- **Projects**: create projects, add members by email, owner and member roles, leave or delete
- **Kanban board**: To do / In progress / Done columns, drag and drop (works with keyboard too), search, "My tasks" filter, progress bar
- **Task cards**: title, description, priority, due date (with overdue / due soon highlighting), assignee (members only)
- **Comments inside tasks**: threaded per task, authors and project owners can delete
- **Real-time updates (Socket.io)**: tasks, drags, comments and member changes appear instantly for everyone on the board, with a live "N online" indicator and a banner if someone edits the task you have open
- **Notifications**: bell with unread badge; you are notified when you are added to a project, assigned a task, or someone comments on your task. Click one to jump straight to the task
- Responsive layout, light and dark mode

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (Vite), React Router, `@hello-pangea/dnd` |
| Backend | Node.js, Express |
| Real-time | Socket.io (rooms per project and per user) |
| Database | MongoDB Atlas with Mongoose |
| Auth | JWT + bcryptjs |

## Project structure

```
CodeAlpha_ProjectManager/
  server/
    models/       User, Project, Task, Comment, Notification
    routes/       auth, projects, tasks, comments, notifications
    middleware/   auth (JWT)
    utils/        helpers, notify, realtime (Socket.io helpers)
    socket.js     Socket.io server: JWT handshake, project rooms, presence
    server.js     Express + HTTP server entry point
    seed.js       demo data
  client/
    src/
      pages/        Login, Register, Projects, ProjectPage
      components/   Board, TaskCard, TaskModal, TaskComments, NotificationBell, MembersModal ...
      context/      AuthContext, SocketContext, ToastContext
```

## Run it locally

You need Node 18+ and a free MongoDB Atlas cluster.

```bash
# 1. Backend
cd server
npm install
cp .env.example .env        # then fill in MONGO_URI and JWT_SECRET
npm run seed                # optional demo data
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173  (API and Socket.io are proxied to :5000)
```

### Environment variables (`server/.env`)

| Name | Description |
|---|---|
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | long random string used to sign tokens |
| `JWT_EXPIRES_IN` | token lifetime, default `7d` |
| `PORT` | default `5000` |

## REST API

All routes except register and login need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | sign up / log in |
| GET | `/api/auth/me` | current user |
| GET, POST | `/api/projects` | list mine / create |
| GET, PUT, DELETE | `/api/projects/:id` | read / rename (owner) / delete (owner) |
| POST | `/api/projects/:id/members` | add a member by email (owner) |
| DELETE | `/api/projects/:id/members/:userId` | remove a member, or leave |
| GET, POST | `/api/projects/:id/tasks` | board tasks / create task |
| GET, PUT, DELETE | `/api/tasks/:id` | read / update / delete |
| PUT | `/api/tasks/:id/move` | drag and drop (`{ status, index }`) |
| GET | `/api/tasks/mine` | tasks assigned to me across projects |
| GET, POST | `/api/tasks/:id/comments` | list / add a comment |
| DELETE | `/api/comments/:id` | delete a comment (author or project owner) |
| GET | `/api/notifications` | my notifications (cursor paging) |
| PUT | `/api/notifications/read-all`, `/api/notifications/:id/read` | mark as read |

## Real-time events (Socket.io)

The browser connects with its JWT. Members join `project:<id>` rooms; every user also has a private `user:<id>` room. The server only pushes events, and only to people who belong to the project.

| Event | Sent when |
|---|---|
| `task:created`, `task:updated`, `task:deleted` | a task is added, edited or removed |
| `board:changed` | a card is dragged to a new position or column |
| `comment:created`, `comment:deleted` | a task comment is added or removed |
| `project:updated`, `project:deleted`, `project:removed` | members change, the project is renamed or deleted, or you are removed |
| `presence:update` | someone opens or leaves the board |
| `notification` | a new notification for you |

## Deploying

The Express server also serves the built React app, so one service is enough (for example on Render):

- **Build command:** `cd client && npm install && npm run build && cd ../server && npm install`
- **Start command:** `cd server && npm start`
- **Environment:** `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`
- In MongoDB Atlas, open Network Access and allow `0.0.0.0/0` so the host can connect.

## Screenshots

_Add screenshots of the board, the task dialog with comments, and the notification bell here._

---
Built by Abdur Rehman as part of the CodeAlpha Full Stack Development Internship.
