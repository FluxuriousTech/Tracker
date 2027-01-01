import express from "express";
import mongoose from "mongoose";
import Lead from "../models/Lead.js";
import User from "../models/User.js";
import { protect, salesOnly, adminOnly, isSalesOrAdmin } from "../middleware/auth.js";

const router = express.Router();

// Everything here is restricted to admins + the Sales team.
router.use(protect, salesOnly);

// Fields an admin may set directly on create/edit.
const FIELDS = [
  "name", "email", "phone", "company", "city", "requirement",
  "projectType", "budget", "timeline", "funding", "source",
  "description", "notes",
];

// ---- helpers ---------------------------------------------------------------
function mapPriority(v) {
  const s = String(v || "").toLowerCase().trim();
  if (s.includes("call") || s === "call_first") return "call_first";
  if (s.includes("long") || s === "long_shot") return "long_shot";
  if (s.includes("good") || s === "good_chance") return "good_chance";
  return "good_chance";
}
function mapStatus(v) {
  const s = String(v || "").toLowerCase().trim();
  if (!s) return "new";
  if (s.includes("proposal")) return "proposal";
  if (s.includes("qualif")) return "qualified";
  if (s.includes("contact")) return "contacted";
  if (s.includes("won")) return "won";
  if (s.includes("lost")) return "lost";
  if (s.includes("new")) return "new";
  return "new";
}
function coerceDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
const isAdmin = (req) => req.user && req.user.role === "admin";

// GET /api/leads - list, default sort handled client-side (optional ?status=)
router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const leads = await Lead.find(filter)
    .populate("createdBy", "name avatarColor")
    .populate("assignedTo", "name avatarColor")
    .populate("lastActionBy", "name avatarColor")
    .sort({ createdAt: -1 });
  res.json(leads);
});

// POST /api/leads - add a new lead from the intake form
router.post("/", async (req, res) => {
  if (!req.body.company || !String(req.body.company).trim())
    return res.status(400).json({ message: "Company is required" });

  const lead = new Lead({ createdBy: req.user._id });
  FIELDS.forEach((f) => { if (req.body[f] !== undefined) lead[f] = req.body[f]; });
  lead.decisionMaker = !!req.body.decisionMaker;
  if (req.body.priority !== undefined) lead.priority = mapPriority(req.body.priority);
  if (req.body.status !== undefined) lead.status = mapStatus(req.body.status);
  if (req.body.deadline !== undefined) lead.deadline = coerceDate(req.body.deadline);
  lead.computeScore();
  await lead.save();
  const populated = await lead.populate("createdBy", "name avatarColor");
  res.status(201).json(populated);
});

// POST /api/leads/bulk - admin bulk import (rows already parsed on the client)
router.post("/bulk", adminOnly, async (req, res) => {
  const rows = Array.isArray(req.body.leads) ? req.body.leads : [];
  if (!rows.length) return res.status(400).json({ message: "No rows to import" });
  if (rows.length > 5000) return res.status(400).json({ message: "Too many rows (max 5000 per import)" });

  // Existing keys from DB (company+phone), to skip duplicates.
  const existing = await Lead.find({}, { company: 1, phone: 1 }).lean();
  const existingKeys = new Set(existing.map((l) => Lead.dedupeKey(l.company, l.phone)));

  const seen = new Set();
  const toInsert = [];
  let skipped = 0, failed = 0;
  const errors = [];

  rows.forEach((row, i) => {
    const company = String(row.company || "").trim();
    if (!company) { failed++; errors.push({ row: i + 1, error: "Missing Company" }); return; }

    const phone = String(row.phone || "").trim();
    const key = Lead.dedupeKey(company, phone);
    if (existingKeys.has(key) || seen.has(key)) { skipped++; return; }
    seen.add(key);

    const lead = new Lead({
      company,
      name: String(row.name || "").trim(),
      email: String(row.email || "").trim().toLowerCase(),
      phone,
      city: String(row.city || "").trim(),
      requirement: String(row.requirement || "").trim(),
      budget: String(row.budget || "").trim(),
      deadline: coerceDate(row.deadline),
      priority: mapPriority(row.priority),
      status: mapStatus(row.status),
      notes: String(row.notes || "").trim(),
      source: String(row.source || "").trim(),
      createdBy: req.user._id,
    });
    lead.computeScore();
    toInsert.push(lead);
  });

  // Auto-allocate the new leads randomly & evenly across Sales employees
  // (round-robin over a shuffled list). On by default; admins are excluded.
  const autoAssign = req.body.autoAssign !== false;
  let salesNames = [];
  if (autoAssign && toInsert.length) {
    const candidates = await User.find({ active: { $ne: false }, role: { $ne: "admin" } })
      .populate("team", "name");
    const sales = candidates.filter(
      (u) => /sales/i.test(u.designation || "") || /sales/i.test(u.team?.name || "")
    );
    if (sales.length) {
      // Fisher-Yates shuffle so the starting person varies each import
      for (let i = sales.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [sales[i], sales[j]] = [sales[j], sales[i]];
      }
      toInsert.forEach((lead, i) => { lead.assignedTo = sales[i % sales.length]._id; });
      salesNames = sales.map((u) => u.name);
    }
  }

  let added = 0;
  if (toInsert.length) {
    try {
      const inserted = await Lead.insertMany(toInsert, { ordered: false });
      added = inserted.length;
    } catch (e) {
      // Partial success: count what went in, mark the rest failed.
      added = e.insertedDocs ? e.insertedDocs.length : 0;
      failed += toInsert.length - added;
    }
  }
  res.json({
    added, skipped, failed, total: rows.length,
    autoAssigned: autoAssign && salesNames.length > 0,
    salesCount: salesNames.length,
    errors: errors.slice(0, 50),
  });
});

// PUT /api/leads/bulk-assign - admin assigns/reassigns many at once
router.put("/bulk-assign", adminOnly, async (req, res) => {
  const ids = (req.body.ids || []).filter((id) => mongoose.isValidObjectId(id));
  const assignedTo = req.body.assignedTo && mongoose.isValidObjectId(req.body.assignedTo)
    ? req.body.assignedTo : null;
  if (!ids.length) return res.status(400).json({ message: "No leads selected" });
  await Lead.updateMany({ _id: { $in: ids } }, { $set: { assignedTo } });
  res.json({ updated: ids.length });
});

// DELETE /api/leads/bulk - admin deletes many at once
router.delete("/bulk", adminOnly, async (req, res) => {
  const ids = (req.body.ids || []).filter((id) => mongoose.isValidObjectId(id));
  if (!ids.length) return res.status(400).json({ message: "No leads selected" });
  const r = await Lead.deleteMany({ _id: { $in: ids } });
  res.json({ deleted: r.deletedCount || 0 });
});

// PUT /api/leads/:id/pick - sales self-assigns an UNASSIGNED lead (atomic).
// Two people can never pick the same lead: the guard is the assignedTo:null filter.
router.put("/:id/pick", async (req, res) => {
  const lead = await Lead.findOneAndUpdate(
    { _id: req.params.id, assignedTo: null },
    { $set: { assignedTo: req.user._id } },
    { new: true }
  )
    .populate("createdBy", "name avatarColor")
    .populate("assignedTo", "name avatarColor")
    .populate("lastActionBy", "name avatarColor");
  if (!lead) {
    const exists = await Lead.findById(req.params.id).select("_id");
    if (!exists) return res.status(404).json({ message: "Lead not found" });
    return res.status(409).json({ message: "Already picked by someone else" });
  }
  res.json(lead);
});

// PUT /api/leads/:id - admin: full edit incl. assign. Sales: only their OWN
// lead's status / call notes / follow-up / last-called.
router.put("/:id", async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });

  const admin = isAdmin(req);
  if (!admin) {
    const mine = lead.assignedTo && lead.assignedTo.equals(req.user._id);
    if (!mine) return res.status(403).json({ message: "You can only update leads assigned to you" });
  }

  let touchedAction = false;
  const touch = () => { touchedAction = true; };

  if (admin) {
    FIELDS.forEach((f) => { if (req.body[f] !== undefined) lead[f] = req.body[f]; });
    if (req.body.decisionMaker !== undefined) lead.decisionMaker = !!req.body.decisionMaker;
    if (req.body.priority !== undefined) lead.priority = mapPriority(req.body.priority);
    if (req.body.deadline !== undefined) lead.deadline = coerceDate(req.body.deadline);
    if (req.body.assignedTo !== undefined) {
      lead.assignedTo = (req.body.assignedTo && mongoose.isValidObjectId(req.body.assignedTo))
        ? req.body.assignedTo : null;
    }
  }

  // Fields both admin and the assigned sales person may change:
  if (req.body.status !== undefined) { lead.status = mapStatus(req.body.status); touch(); }
  if (req.body.callNotes !== undefined) { lead.callNotes = String(req.body.callNotes); touch(); }
  if (req.body.nextFollowUpAt !== undefined) { lead.nextFollowUpAt = coerceDate(req.body.nextFollowUpAt); touch(); }
  if (req.body.lastCalledAt !== undefined) { lead.lastCalledAt = coerceDate(req.body.lastCalledAt); touch(); }

  if (touchedAction) { lead.lastActionBy = req.user._id; lead.lastActionAt = new Date(); }

  lead.computeScore();
  await lead.save();
  const populated = await lead
    .populate("createdBy", "name avatarColor");
  await populated.populate("assignedTo", "name avatarColor");
  await populated.populate("lastActionBy", "name avatarColor");
  res.json(populated);
});

// DELETE /api/leads/:id - admin only
router.delete("/:id", adminOnly, async (req, res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: "Lead not found" });
  await lead.deleteOne();
  res.json({ message: "Lead removed" });
});

export default router;
