import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    color: { type: String, default: "#5b4bd8" },
    description: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Team", teamSchema);
