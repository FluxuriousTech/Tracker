import express from "express";
import PasswordRequest from "../models/PasswordRequest.js";
import User from "../models/User.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { notify } from "../lib/notify.js";

const router = express.Router();

// GET /api/password-requests - pending reset requests (admin)
router.get("/", protect, adminOnly, async (req, res) => {
  const items = await PasswordRequest.find({ status: "pending" })
    .populate("user", "name email avatarColor avatarUrl designation")
    .sort({ createdAt: -1 });
  res.json(items);
});

// POST /api/password-requests/:id/resolve - admin sets a new password (admin)
router.post("/:id/resolve", protect, adminOnly, async (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 4)
    return res.status(400).json({ message: "Password must be at least 4 characters" });

  const reqDoc = await PasswordRequest.findById(req.params.id);
  if (!reqDoc) return res.status(404).json({ message: "Request not found" });

  const user = await User.findById(reqDoc.user);
  if (!user) return res.status(404).json({ message: "User not found" });

  user.password = password; // hashed by pre-save hook
  await user.save();

  reqDoc.status = "resolved";
  reqDoc.resolvedBy = req.user._id;
  await reqDoc.save();

  await notify(user._id, {
    type: "password_done",
    text: "An admin set a new password for your account. You can log in now.",
    link: "/",
  });

  res.json({ message: "Password updated" });
});

export default router;
