import express from "express";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { nextSeq } from "../models/Counter.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { notify, notifyAdmins } from "../lib/notify.js";

const router = express.Router();
const STATUSES = ["todo", "inprogress", "review", "done"];
const STATUS_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", done: "Done" };

// Record when a task first reaches "done"; clear it if it moves back out.
// Used for on-time delivery metrics on the performance snapshot.
function stampCompletion(task, newStatus) {
  if (newStatus === "done" && task.status !== "done" && !task.completedAt) {
    task.completedAt = new Date();
  } else if (newStatus !== "done" && task.status === "done") {
    task.completedAt = null;
  }
}

// GET /api/tasks
//  - admin: all tasks (optionally filtered by ?assignee=ID)
//  - employee: only tasks assigned to members of their own team
router.get("/", protect, async (req, res) => {
  const filter = {};

  if (req.user.role === "admin") {
    if (req.query.assignee) filter.assignee = req.query.assignee;
  } else {
    // Build the set of teammates whose tasks this employee may see
    let teammateIds = [req.user._id];
    if (req.user.team) {
      const teammates = await User.find({ team: req.user.team }).select("_id");
      teammateIds = teammates.map((u) => u._id);
    }
    filter.assignee = { $in: teammateIds };
  }

  const tasks = await Task.find(filter)
    .populate("assignee", "name designation avatarColor email")
    .populate("createdBy", "name")
    .populate("requestedBy", "name avatarColor")
    .sort({ status: 1, order: 1, createdAt: 1 });
  res.json(tasks);
});

// POST /api/tasks - create a task (admin only)
router.post("/", protect, adminOnly, async (req, res) => {
  const { title, description, status, priority, assignee, dueDate, tags } = req.body;
  if (!title) return res.status(400).json({ message: "Title is required" });

  const colStatus = STATUSES.includes(status) ? status : "todo";
  const count = await Task.countDocuments({ status: colStatus });
  const seq = await nextSeq("task");
  const task = await Task.create({
    code: `FTX-${String(seq).padStart(3, "0")}`,
    title,
    description: description || "",
    status: colStatus,
    priority: priority || "medium",
    assignee: assignee || null,
    createdBy: req.user._id,
    dueDate: dueDate || null,
    tags: tags || [],
    order: count,
  });
  if (task.assignee) {
    await notify(task.assignee, {
      type: "task_assigned",
      text: `You were assigned ${task.code}: "${task.title}"`,
      link: "/",
    });
  }
  const populated = await task.populate("assignee", "name designation avatarColor email");
  res.status(201).json(populated);
});

// PUT /api/tasks/:id - update any field (admin only)
router.put("/:id", protect, adminOnly, async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });

  const fields = ["title", "description", "status", "priority", "assignee", "dueDate", "tags"];
  for (const f of fields) {
    if (req.body[f] !== undefined) task[f] = req.body[f] === "" && f === "assignee" ? null : req.body[f];
  }
  // an admin editing the status resolves any pending request
  if (req.body.status !== undefined) {
    task.pendingStatus = null;
    task.requestedBy = null;
    task.requestedAt = null;
  }
  await task.save();
  const populated = await populateTask(task);
  res.json(populated);
});

async function populateTask(task) {
  return task.populate([
    { path: "assignee", select: "name designation avatarColor email" },
    { path: "requestedBy", select: "name avatarColor" },
  ]);
}

// PATCH /api/tasks/:id/move - move card between columns / reorder
//  - admin: applies immediately (and clears any pending request)
//  - employee (own task only): creates a pending request for admin approval
router.patch("/:id/move", protect, async (req, res) => {
  const { status, order } = req.body;
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });

  if (req.user.role === "admin") {
    if (status && STATUSES.includes(status)) {
      stampCompletion(task, status);
      task.status = status;
    }
    if (typeof order === "number") task.order = order;
    // an admin move overrides any pending request
    task.pendingStatus = null;
    task.requestedBy = null;
    task.requestedAt = null;
    await task.save();
    return res.json(await populateTask(task));
  }

  // --- employee ---
  if (!task.assignee || !task.assignee.equals(req.user._id)) {
    return res.status(403).json({ message: "You can only update your own tasks" });
  }
  if (!status || !STATUSES.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }
  if (status === task.status) {
    // dropped back where it was -> cancel any pending request
    task.pendingStatus = null;
    task.requestedBy = null;
    task.requestedAt = null;
  } else {
    // record the request; actual status stays unchanged until approved
    task.pendingStatus = status;
    task.requestedBy = req.user._id;
    task.requestedAt = new Date();
  }
  await task.save();
  if (task.pendingStatus) {
    await notifyAdmins({
      type: "task_request",
      text: `${req.user.name} requested to move ${task.code || "a task"} to ${STATUS_LABELS[task.pendingStatus]}`,
      link: "/",
    }, req.user._id);
  }
  res.json(await populateTask(task));
});

// PATCH /api/tasks/:id/approve (admin) - apply the pending status change
router.patch("/:id/approve", protect, adminOnly, async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  if (!task.pendingStatus) return res.status(400).json({ message: "No pending request" });

  const newStatus = task.pendingStatus;
  stampCompletion(task, newStatus);
  task.status = newStatus;
  task.order = await Task.countDocuments({ status: task.status });
  task.pendingStatus = null;
  task.requestedBy = null;
  task.requestedAt = null;
  await task.save();
  if (task.assignee) {
    await notify(task.assignee, {
      type: "task_decision",
      text: `Your request to move ${task.code || "a task"} to ${STATUS_LABELS[newStatus]} was approved ✅`,
      link: "/",
    });
  }
  res.json(await populateTask(task));
});

// PATCH /api/tasks/:id/reject (admin) - dismiss the pending request
router.patch("/:id/reject", protect, adminOnly, async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  const rejected = task.pendingStatus;
  task.pendingStatus = null;
  task.requestedBy = null;
  task.requestedAt = null;
  await task.save();
  if (task.assignee && rejected) {
    await notify(task.assignee, {
      type: "task_decision",
      text: `Your request to move ${task.code || "a task"} to ${STATUS_LABELS[rejected]} was declined`,
      link: "/",
    });
  }
  res.json(await populateTask(task));
});

// DELETE /api/tasks/:id (admin only)
router.delete("/:id", protect, adminOnly, async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  await task.deleteOne();
  res.json({ message: "Task deleted" });
});

export default router;
