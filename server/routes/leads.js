import express from "express";
import Lead from "../models/Lead.js";
import { protect, salesOnly } from "../middleware/auth.js";

const router = express.Router();

// Everything here is restricted to admins + the Sales team.
router.use(protect, salesOnly);

const FIELDS = [
  "name", "email", "phone", "company", "projectType",
  "budget", "timeline", "funding", "source", "description", "notes",
];

// GET /api/leads - list, newest first (optional ?status=)
router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const leads = await Lead.find(filter)
    .populate("createdBy", "name avatarColor")
    .sort({ createdAt: -1 });
  res.json(leads);
});

// POST /api/leads - add a new lead from the intake form
router.post("/", async (req, res) => {
  if (!req.body.name || !String(req.body.name).trim())
    return res.status(400).json({ message: "Contact name is required" });

  const lead = new Lead({ createdBy: req.user._id });
  FIELDS.forEach((f) => { if (req.body[f] !== undefined) lead[f] = req.body[f]; });
  lead.decisionMaker = !!req.body.decisionMaker;
  lead.computeScore();
  await lead.save();
  const populated = await lead.populate("createdBy", "name avatarColor");
  res.status(201).json(populated);
});

// PUT /api/leads/:id - update fields / status
router.put("/:id", async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });

  FIELDS.forEach((f) => { if (req.body[f] !== undefined) lead[f] = req.body[f]; });
  if (req.body.decisionMaker !== undefined) lead.decisionMaker = !!req.body.decisionMaker;
  if (req.body.status !== undefined) lead.status = req.body.status;
  lead.computeScore();
  await lead.save();
  const populated = await lead.populate("createdBy", "name avatarColor");
  res.json(populated);
});

// DELETE /api/leads/:id
router.delete("/:id", async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });
  await lead.deleteOne();
  res.json({ message: "Lead removed" });
});

export default router;
