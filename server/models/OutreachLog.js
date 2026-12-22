import mongoose from "mongoose";

// One record per outreach email attempt — used for daily send caps + history.
const outreachLogSchema = new mongoose.Schema(
  {
    to: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, default: "" },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["sent", "failed"], default: "sent" },
    error: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("OutreachLog", outreachLogSchema);
