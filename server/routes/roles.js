import express from "express";
import Role from "../models/Role.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = express.Router();

const DEFAULTS = [
  "Frontend Developer",
  "Backend Developer",
  "Full-Stack Developer",
  "UI/UX Designer",
  "Sales Executive",
  "Social Media Manager",
  "Video Editor",
  "Team Member",
];

// GET /api/roles - any signed-in user (needed to populate the dropdown).
// Lazily seeds a sensible default set the first time it's empty.
router.get("/", protect, async (req, res) => {
  let roles = await Role.find().sort({ name: 1 });
  if (roles.length === 0) {
    await Role.insertMany(DEFAULTS.map((name) => ({ name })));
    roles = await Role.find().sort({ name: 1 });
  }
  res.json(roles);
});

// POST /api/roles - add a new role (admin only)
router.post("/", protect, adminOnly, async (req, res) => {
  const { name } = req.body;
  if (typeof name !== "string" || !name.trim())
    return res.status(400).json({ message: "Role name is required" });
  const clean = name.trim().slice(0, 60);
  const existing = await Role.findOne({ name: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  if (existing) return res.status(200).json(existing); // idempotent
  const role = await Role.create({ name: clean });
  res.status(201).json(role);
});

// DELETE /api/roles/:id - remove a role (admin only)
router.delete("/:id", protect, adminOnly, async (req, res) => {
  await Role.findByIdAndDelete(req.params.id);
  res.json({ message: "Role removed" });
});

export default router;
