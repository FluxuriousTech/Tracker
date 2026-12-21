import express from "express";
import Leave from "../models/Leave.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { notify, notifyAdmins } from "../lib/notify.js";

const router = express.Router();

// GET /api/leaves - admin: all; employee: own
router.get("/", protect, async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { user: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  const leaves = await Leave.find(filter)
    .populate("user", "name avatarColor designation")
    .populate("decidedBy", "name")
    .sort({ createdAt: -1 });
  res.json(leaves);
});

// POST /api/leaves - apply for leave (any logged-in user)
router.post("/", protect, async (req, res) => {
  const { startDate, endDate, type, reason } = req.body;
  if (!startDate || !endDate)
    return res.status(400).json({ message: "Start and end dates are required" });
  if (endDate < startDate)
    return res.status(400).json({ message: "End date cannot be before start date" });

  const leave = await Leave.create({
    user: req.user._id,
    startDate,
    endDate,
    type: type || "casual",
    reason: reason || "",
  });
  const populated = await leave.populate("user", "name avatarColor designation");
  await notifyAdmins({
    type: "leave_request",
    text: `${req.user.name} applied for ${type || "casual"} leave (${startDate} → ${endDate})`,
    link: "/leaves",
  }, req.user._id);
  res.status(201).json(populated);
});

// PATCH /api/leaves/:id/approve (admin)
router.patch("/:id/approve", protect, adminOnly, async (req, res) => {
  const leave = await Leave.findById(req.params.id);
  if (!leave) return res.status(404).json({ message: "Leave not found" });
  leave.status = "approved";
  leave.decidedBy = req.user._id;
  await leave.save();
  await notify(leave.user, { type: "leave_decision", text: "Your leave request was approved ✅", link: "/leaves" });
  res.json(await leave.populate([
    { path: "user", select: "name avatarColor designation" },
    { path: "decidedBy", select: "name" },
  ]));
});

// PATCH /api/leaves/:id/reject (admin)
router.patch("/:id/reject", protect, adminOnly, async (req, res) => {
  const leave = await Leave.findById(req.params.id);
  if (!leave) return res.status(404).json({ message: "Leave not found" });
  leave.status = "rejected";
  leave.decidedBy = req.user._id;
  await leave.save();
  await notify(leave.user, { type: "leave_decision", text: "Your leave request was declined", link: "/leaves" });
  res.json(await leave.populate([
    { path: "user", select: "name avatarColor designation" },
    { path: "decidedBy", select: "name" },
  ]));
});

// DELETE /api/leaves/:id - employee cancels own pending; admin deletes any
router.delete("/:id", protect, async (req, res) => {
  const leave = await Leave.findById(req.params.id);
  if (!leave) return res.status(404).json({ message: "Leave not found" });
  const own = leave.user.equals(req.user._id);
  if (req.user.role !== "admin") {
    if (!own) return res.status(403).json({ message: "Not allowed" });
    if (leave.status !== "pending")
      return res.status(400).json({ message: "Only pending requests can be cancelled" });
  }
  await leave.deleteOne();
  res.json({ message: "Leave removed" });
});

export default router;
