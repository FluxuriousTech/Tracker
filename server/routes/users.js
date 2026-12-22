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
  const users = await User.find(filter)
    .select("-password")
    .populate("team", "name color")
    .sort({ createdAt: 1 });
  res.json(users);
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

  const stats = {
    total: tasks.length,
    todo: tasks.filter((t) => t.status === "todo").length,
    inprogress: tasks.filter((t) => t.status === "inprogress").length,
    review: tasks.filter((t) => t.status === "review").length,
    done: tasks.filter((t) => t.status === "done").length,
    overdue: tasks.filter((t) => t.dueDate && t.status !== "done" && new Date(t.dueDate) < new Date()).length,
    leavesApproved: leaves.filter((l) => l.status === "approved").length,
    leavesPending: leaves.filter((l) => l.status === "pending").length,
    logsCount: await WorkLog.countDocuments({ user: user._id }),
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
