import express from "express";
import WorkLog from "../models/WorkLog.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// GET /api/worklogs?user=ID&month=YYYY-MM
//  - employee: only their own logs (the ?user is ignored)
//  - admin: any user's logs (?user), or all
router.get("/", protect, async (req, res) => {
  const filter = {};
  if (req.user.role === "admin") {
    if (req.query.user) filter.user = req.query.user;
  } else {
    filter.user = req.user._id;
  }
  if (req.query.month) filter.date = { $regex: `^${req.query.month}` };

  const logs = await WorkLog.find(filter)
    .populate("user", "name avatarColor designation")
    .sort({ date: -1 });
  res.json(logs);
});

// POST /api/worklogs - create/update the logged-in user's log for a date
router.post("/", protect, async (req, res) => {
  const { date, content } = req.body;
  if (!date) return res.status(400).json({ message: "Date is required" });

  const log = await WorkLog.findOneAndUpdate(
    { user: req.user._id, date },
    { content: content || "" },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).populate("user", "name avatarColor designation");
  res.json(log);
});

// DELETE /api/worklogs/:id - remove own log (or admin any)
router.delete("/:id", protect, async (req, res) => {
  const log = await WorkLog.findById(req.params.id);
  if (!log) return res.status(404).json({ message: "Log not found" });
  if (req.user.role !== "admin" && !log.user.equals(req.user._id)) {
    return res.status(403).json({ message: "Not allowed" });
  }
  await log.deleteOne();
  res.json({ message: "Log deleted" });
});

export default router;
