import mongoose from "mongoose";

const leadSchema = new mongoose.Schema(
  {
    // Contact
    // Company is the primary required field (enforced in routes so existing
    // rows without one are never invalidated). "name" = contact person.
    company: { type: String, trim: true, maxlength: 160 },
    name: { type: String, default: "", trim: true, maxlength: 120 }, // contact person
    email: { type: String, trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 60 }, // text: never lose leading zeros
    city: { type: String, default: "", trim: true, maxlength: 120 },

    // Qualification / request
    requirement: { type: String, default: "", trim: true, maxlength: 2000 },
    projectType: { type: String, default: "", trim: true, maxlength: 60 },
    budget: { type: String, default: "", trim: true, maxlength: 80 }, // free text e.g. "₹3.15 lakh"
    deadline: { type: Date, default: null },
    timeline: { type: String, default: "", trim: true, maxlength: 60 },
    funding: { type: String, default: "", trim: true, maxlength: 60 },
    decisionMaker: { type: Boolean, default: false },
    source: { type: String, default: "", trim: true, maxlength: 300 }, // may be a link
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    notes: { type: String, default: "", trim: true, maxlength: 2000 },

    priority: {
      type: String,
      enum: ["call_first", "good_chance", "long_shot"],
      default: "good_chance",
    },

    // Pipeline
    status: {
      type: String,
      enum: ["new", "contacted", "qualified", "proposal", "won", "lost"],
      default: "new",
    },
    score: { type: Number, default: 0 }, // auto-computed 0-100

    // Assignment (sales team picks / admin assigns)
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

    // Call tracking
    callNotes: { type: String, default: "", trim: true, maxlength: 4000 },
    lastCalledAt: { type: Date, default: null },
    nextFollowUpAt: { type: Date, default: null },

    // Audit: who last changed status / call notes / follow-up, and when
    lastActionBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    lastActionAt: { type: Date, default: null },

    // Outreach tracking
    lastContactedAt: { type: Date, default: null },
    outreachCount: { type: Number, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// Normalized key for duplicate detection: same company AND phone,
// ignoring spaces, dashes and case.
leadSchema.statics.dedupeKey = function (company, phone) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[\s\-()+.]/g, "").trim();
  return norm(company) + "|" + norm(phone);
};

// Simple qualification score so the team can prioritise hot leads.
leadSchema.methods.computeScore = function () {
  let s = 0;
  const b = (this.budget || "").toLowerCase();
  if (b.includes("5l") || b.includes("5 l") || b.includes("5lakh") || b.includes("enterprise")) s += 35;
  else if (b.includes("3l") || b.includes("3 l")) s += 28;
  else if (b.includes("1l") || b.includes("1 l")) s += 20;
  else if (b.includes("50")) s += 10;

  const t = (this.timeline || "").toLowerCase();
  if (t.includes("asap") || t.includes("immediate")) s += 25;
  else if (t.includes("1 month") || t.includes("1month")) s += 20;
  else if (t.includes("1-3") || t.includes("1–3")) s += 12;
  else if (t.includes("3")) s += 6;

  const f = (this.funding || "").toLowerCase();
  if (f.includes("series") || f.includes("enterprise")) s += 20;
  else if (f.includes("seed") || f.includes("funded")) s += 15;
  else if (f.includes("bootstrap")) s += 8;

  if (this.decisionMaker) s += 15;
  if (this.email) s += 3;
  if (this.phone) s += 2;

  this.score = Math.min(100, s);
  return this.score;
};

export default mongoose.model("Lead", leadSchema);
