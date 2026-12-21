import express from "express";
import Comment from "../models/Comment.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import { notify } from "../lib/notify.js";

const router = express.Router();

// Can this user see/comment on this task?
async function canAccess(user, task) {
  if (user.role === "admin") return true;
  if (!task.assignee) return false;
  if (task.assignee.equals(user._id)) return true;
  if (!user.team) return false;
  const assignee = await User.findById(task.assignee).select("team");
  return assignee?.team && user.team && assignee.team.equals(user.team);
}

// GET /api/tasks/:taskId/comments
router.get("/tasks/:taskId/comments", protect, async (req, res) => {
  const task = await Task.findById(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found" });
  if (!(await canAccess(req.user, task)))
    return res.status(403).json({ message: "Not allowed" });

  const comments = await Comment.find({ task: task._id })
    .populate("author", "name avatarColor designation role")
    .sort({ createdAt: 1 });
  res.json(comments);
});

// POST /api/tasks/:taskId/comments
router.post("/tasks/:taskId/comments", protect, async (req, res) => {
  const { text, mentions } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ message: "Comment can't be empty" });

  const task = await Task.findById(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found" });
  if (!(await canAccess(req.user, task)))
    return res.status(403).json({ message: "Not allowed" });

  const comment = await Comment.create({ task: task._id, author: req.user._id, text: text.trim() });

  const notified = new Set([req.user._id.toString()]);
  // Notify mentioned users
  if (Array.isArray(mentions)) {
    for (const id of mentions) {
      if (id && !notified.has(id.toString())) {
        notified.add(id.toString());
        await notify(id, {
          type: "mention",
          text: `${req.user.name} mentioned you on ${task.code || "a task"}`,
          link: "/",
        });
      }
    }
  }
  // Notify the task's assignee (if not the author and not already notified)
  if (task.assignee && !notified.has(task.assignee.toString())) {
    await notify(task.assignee, {
      type: "comment",
      text: `${req.user.name} commented on ${task.code || "your task"}`,
      link: "/",
    });
  }

  res.status(201).json(await comment.populate("author", "name avatarColor designation role"));
});

// DELETE /api/comments/:id - author or admin
router.delete("/comments/:id", protect, async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) return res.status(404).json({ message: "Comment not found" });
  if (req.user.role !== "admin" && !comment.author.equals(req.user._id))
    return res.status(403).json({ message: "Not allowed" });
  await comment.deleteOne();
  res.json({ message: "Comment deleted" });
});

export default router;
