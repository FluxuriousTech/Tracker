import express from "express";
import Team from "../models/Team.js";
import User from "../models/User.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = express.Router();

// GET /api/teams - list teams (admin: all; employee: only their own team)
router.get("/", protect, async (req, res) => {
  if (req.user.role === "admin") {
    const teams = await Team.find().sort({ createdAt: 1 });
    return res.json(teams);
  }
  // employee: just their team (if any)
  if (!req.user.team) return res.json([]);
  const team = await Team.findById(req.user.team);
  res.json(team ? [team] : []);
});

// POST /api/teams (admin)
router.post("/", protect, adminOnly, async (req, res) => {
  const { name, color, description } = req.body;
  if (!name) return res.status(400).json({ message: "Team name is required" });
  const team = await Team.create({ name, color: color || "#5b4bd8", description: description || "" });
  res.status(201).json(team);
});

// PUT /api/teams/:id (admin)
router.put("/:id", protect, adminOnly, async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) return res.status(404).json({ message: "Team not found" });
  const { name, color, description } = req.body;
  if (name !== undefined) team.name = name;
  if (color !== undefined) team.color = color;
  if (description !== undefined) team.description = description;
  await team.save();
  res.json(team);
});

// DELETE /api/teams/:id (admin) - unassign its members first
router.delete("/:id", protect, adminOnly, async (req, res) => {
  const team = await Team.findById(req.params.id);
  if (!team) return res.status(404).json({ message: "Team not found" });
  await User.updateMany({ team: team._id }, { team: null });
  await team.deleteOne();
  res.json({ message: "Team deleted" });
});

export default router;
