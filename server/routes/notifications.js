import express from "express";
import Notification from "../models/Notification.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// GET /api/notifications - recent notifications for the logged-in user
router.get("/", protect, async (req, res) => {
  const items = await Notification.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(40);
  res.json(items);
});

// GET /api/notifications/count - unread count
router.get("/count", protect, async (req, res) => {
  const count = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ count });
});

// PATCH /api/notifications/read-all
router.patch("/read-all", protect, async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ message: "All marked read" });
});

// PATCH /api/notifications/:id/read
router.patch("/:id/read", protect, async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  res.json({ message: "Marked read" });
});

export default router;
