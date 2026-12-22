import mongoose from "mongoose";

const leadSchema = new mongoose.Schema(
  {
    // Contact
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 40 },
    company: { type: String, trim: true, maxlength: 120 },

    // Qualification
    projectType: { type: String, default: "", trim: true, maxlength: 60 },
    budget: { type: String, default: "", trim: true, maxlength: 60 },
    timeline: { type: String, default: "", trim: true, maxlength: 60 },
    funding: { type: String, default: "", trim: true, maxlength: 60 },
    decisionMaker: { type: Boolean, default: false },
    source: { type: String, default: "", trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    notes: { type: String, default: "", trim: true, maxlength: 2000 },

    // Pipeline
    status: {
      type: String,
      enum: ["new", "contacted", "qualified", "proposal", "won", "lost"],
      default: "new",
    },
    score: { type: Number, default: 0 }, // auto-computed 0-100

    // Outreach tracking
    lastContactedAt: { type: Date, default: null },
    outreachCount: { type: Number, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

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
