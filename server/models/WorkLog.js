import mongoose from "mongoose";

const workLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Day the log is for, stored as YYYY-MM-DD for easy lookups
    date: { type: String, required: true },
    content: { type: String, default: "" },
  },
  { timestamps: true }
);

// One log per user per day
workLogSchema.index({ user: 1, date: 1 }, { unique: true });

export default mongoose.model("WorkLog", workLogSchema);
