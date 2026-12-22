import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import PasswordRequest from "../models/PasswordRequest.js";
import { protect } from "../middleware/auth.js";
import { notifyAdmins } from "../lib/notify.js";

const router = express.Router();

function signToken(id) {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// Only allow a data:image/... base64 string, an https URL, or empty.
function validAvatarUrl(v) {
  return (
    v === "" ||
    /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(v) ||
    /^https:\/\/[^\s]+$/i.test(v)
  );
}

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password)
    return res.status(400).json({ message: "Email and password required" });

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  if (user.active === false) {
    return res.status(403).json({ message: "This account has been deactivated. Contact your admin." });
  }
  await user.populate("team", "name color");
  res.json({ token: signToken(user._id), user: user.toSafeJSON() });
});

// GET /api/auth/me  - current logged-in user
router.get("/me", protect, async (req, res) => {
  await req.user.populate("team", "name color");
  res.json({ user: req.user });
});

// POST /api/auth/forgot - raise a password-reset request to the admin
router.post("/forgot", async (req, res) => {
  const { email } = req.body;
  if (typeof email !== "string" || !email)
    return res.status(400).json({ message: "Email is required" });
  const user = await User.findOne({ email: email.toLowerCase() });
  // Always respond success (don't reveal whether the email exists)
  if (user) {
    const existing = await PasswordRequest.findOne({ user: user._id, status: "pending" });
    if (!existing) {
      await PasswordRequest.create({ user: user._id });
      await notifyAdmins({
        type: "password_request",
        text: `${user.name} requested a password reset`,
        link: `/employee/${user._id}`,
      });
    }
  }
  res.json({ message: "If that account exists, the admin has been notified to reset your password." });
});

// POST /api/auth/change-password - self-service change
router.post("/change-password", protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword)
    return res.status(400).json({ message: "Both fields are required" });
  if (typeof newPassword !== "string" || newPassword.length < 6)
    return res.status(400).json({ message: "New password must be at least 6 characters" });

  const user = await User.findById(req.user._id);
  if (!(await user.matchPassword(currentPassword)))
    return res.status(400).json({ message: "Current password is incorrect" });

  user.password = newPassword;
  await user.save();
  res.json({ message: "Password changed" });
});

// PUT /api/auth/profile - edit own profile
router.put("/profile", protect, async (req, res) => {
  const { name, designation, avatarColor, avatarUrl, phone, bio } = req.body;
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const user = await User.findById(req.user._id);
  if (name) user.name = str(name, 80);
  if (designation !== undefined) user.designation = str(designation, 80);
  if (avatarColor && /^#[0-9a-f]{3,8}$/i.test(avatarColor)) user.avatarColor = avatarColor;
  if (avatarUrl !== undefined) {
    if (!validAvatarUrl(avatarUrl))
      return res.status(400).json({ message: "Invalid avatar image" });
    user.avatarUrl = avatarUrl;
  }
  if (phone !== undefined) user.phone = str(phone, 30);
  if (bio !== undefined) user.bio = str(bio, 600);
  await user.save();
  await user.populate("team", "name color");
  res.json({ user: user.toSafeJSON() });
});

export default router;
