import express from "express";
import User from "../models/User.js";
import Task from "../models/Task.js";
import Leave from "../models/Leave.js";
import WorkLog from "../models/WorkLog.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = express.Router();
const COLORS = ["#5b4bd8", "#e0567a", "#2fa98c", "#e08a2f", "#3a7bd5", "#9b59b6", "#16a085"];

// GET /api/users - admin: all employees; employee: only their teammates
// Admins are never listed here (not assignable, not a team member).
router.get("/", protect, async (req, res) => {
  let filter = { role: "employee" };
  if (req.user.role !== "admin") {
    // An employee only sees members of their own team (plus themselves)
    filter = req.user.team
      ? { team: req.user.team, role: "employee" }
      : { _id: req.user._id };
  }
  // By default only active users (for task assignment). Teams view passes ?all=1
  // so admins can see and reactivate deactivated people.
  if (!(req.user.role === "admin" && (req.query.all === "1" || req.query.all === "true"))) {
    filter.active = { $ne: false };
  }
  const users = await User.find(filter)
    .select("-password")
    .populate("team", "name color")
    .sort({ createdAt: 1 });
  res.json(users);
});

// PUT /api/users/:id/deactivate - offboard: block login + handle open tasks
//   body: { taskAction: "unassign" | "reassign", reassignTo?: userId }
router.put("/:id/deactivate", protect, adminOnly, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "Employee not found" });
  if (user._id.equals(req.user._id))
    return res.status(400).json({ message: "You cannot deactivate your own account" });

  const { taskAction, reassignTo } = req.body;
  const openFilter = { assignee: user._id, status: { $ne: "done" } };

  if (taskAction === "reassign" && reassignTo) {
    const target = await User.findById(reassignTo);
    if (!target) return res.status(400).json({ message: "Reassign target not found" });
    await Task.updateMany(openFilter, { assignee: target._id });
  } else {
    // default + "unassign": send their open tasks back to Unassigned
    await Task.updateMany(openFilter, { assignee: null });
  }

  user.active = false;
  user.deactivatedAt = new Date();
  await user.save();
  const populated = await user.populate("team", "name color");
  res.json(populated.toSafeJSON());
});

// PUT /api/users/:id/reactivate - restore access
router.put("/:id/reactivate", protect, adminOnly, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "Employee not found" });
  user.active = true;
  user.deactivatedAt = null;
  await user.save();
  const populated = await user.populate("team", "name color");
  res.json(populated.toSafeJSON());
});

// POST /api/users/heartbeat - mark the logged-in user as active right now.
// The client pings this on an interval; admins read `lastSeen` for presence.
router.post("/heartbeat", protect, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { lastSeen: new Date() });
  res.json({ ok: true, at: new Date() });
});

// GET /api/users/:id/profile - full profile + dashboard (admin, or the user themselves)
router.get("/:id/profile", protect, async (req, res) => {
  if (req.user.role !== "admin" && req.user._id.toString() !== req.params.id)
    return res.status(403).json({ message: "Not allowed" });

  const user = await User.findById(req.params.id).select("-password").populate("team", "name color");
  if (!user) return res.status(404).json({ message: "Employee not found" });

  const tasks = await Task.find({ assignee: user._id })
    .populate("assignee", "name avatarColor")
    .sort({ status: 1, dueDate: 1 });
  const leaves = await Leave.find({ user: user._id }).sort({ createdAt: -1 });
  const logs = await WorkLog.find({ user: user._id }).sort({ date: -1 }).limit(14);

  const now = new Date();
  const done = tasks.filter((t) => t.status === "done");
  const overdue = tasks.filter((t) => t.dueDate && t.status !== "done" && new Date(t.dueDate) < now);

  // On-time delivery: of done tasks that had a due date AND a recorded completion
  // date, how many were finished on or before the due date.
  const tracked = done.filter((t) => t.dueDate && t.completedAt);
  const onTime = tracked.filter((t) => new Date(t.completedAt) <= new Date(t.dueDate));
  const onTimeRate = tracked.length ? Math.round((onTime.length / tracked.length) * 100) : null;

  const completionRate = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const logsCount = await WorkLog.countDocuments({ user: user._id });

  // Recency: days since last active ping
  const daysSinceSeen = user.lastSeen
    ? Math.floor((now - new Date(user.lastSeen)) / (1000 * 60 * 60 * 24))
    : null;

  // Performance score (0-100): weighted blend, tuned for intern evaluation.
  //  completion 40% · on-time 30% (neutral 70 if untracked) · overdue penalty · activity 15%
  const onTimeComponent = onTimeRate === null ? 70 : onTimeRate;
  const overduePenalty = Math.min(100, overdue.length * 20); // each open overdue stings
  const activityScore = logsCount > 0 || daysSinceSeen === null ? 100 : (daysSinceSeen <= 3 ? 100 : daysSinceSeen <= 7 ? 60 : 25);
  let score = Math.round(
    completionRate * 0.4 +
    onTimeComponent * 0.3 +
    (100 - overduePenalty) * 0.15 +
    activityScore * 0.15
  );
  score = Math.max(0, Math.min(100, score));

  let scoreLabel = "Needs attention";
  if (score >= 75) scoreLabel = "Excellent";
  else if (score >= 55) scoreLabel = "On track";

  const stats = {
    total: tasks.length,
    todo: tasks.filter((t) => t.status === "todo").length,
    inprogress: tasks.filter((t) => t.status === "inprogress").length,
    review: tasks.filter((t) => t.status === "review").length,
    done: done.length,
    overdue: overdue.length,
    completionRate,
    onTimeRate,          // null when nothing trackable yet
    onTimeTracked: tracked.length,
    leavesApproved: leaves.filter((l) => l.status === "approved").length,
    leavesPending: leaves.filter((l) => l.status === "pending").length,
    logsCount,
    daysSinceSeen,
    performanceScore: score,
    performanceLabel: scoreLabel,
  };

  res.json({ user, tasks, leaves, logs, stats });
});

// POST /api/users - add an employee (admin only)
router.post("/", protect, adminOnly, async (req, res) => {
  const { name, email, password, designation, role, team } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ message: "Name, email and password are required" });

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) return res.status(400).json({ message: "Email already in use" });

  const user = await User.create({
    name,
    email,
    password,
    designation: designation || "Team Member",
    role: role === "admin" ? "admin" : "employee",
    team: team || null,
    avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)],
  });
  const populated = await user.populate("team", "name color");
  res.status(201).json(populated.toSafeJSON());
});

// PUT /api/users/:id - update an employee (admin only)
router.put("/:id", protect, adminOnly, async (req, res) => {
  const { name, email, designation, role, password, team } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "Employee not found" });

  if (name) user.name = name;
  if (email) user.email = email;
  if (designation) user.designation = designation;
  if (role) user.role = role === "admin" ? "admin" : "employee";
  if (team !== undefined) user.team = team || null;
  if (password) user.password = password; // re-hashed by pre-save hook
  await user.save();
  const populated = await user.populate("team", "name color");
  res.json(populated.toSafeJSON());
});

// DELETE /api/users/:id - remove an employee (admin only)
router.delete("/:id", protect, adminOnly, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "Employee not found" });
  if (user._id.equals(req.user._id))
    return res.status(400).json({ message: "You cannot delete your own account" });

  // Unassign their tasks rather than deleting the work
  await Task.updateMany({ assignee: user._id }, { assignee: null });
  await user.deleteOne();
  res.json({ message: "Employee removed" });
});

export default router;
