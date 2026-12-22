import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    // "admin" can manage everyone; "employee" is a team member
    role: { type: String, enum: ["admin", "employee"], default: "employee" },
    // Job title / department shown on the board
    designation: { type: String, default: "Team Member", trim: true },
    avatarColor: { type: String, default: "#5b4bd8" },
    avatarUrl: { type: String, default: "" }, // small base64 data URL
    phone: { type: String, default: "" },
    bio: { type: String, default: "" },
    // Team the employee belongs to (null = unassigned)
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
    // Last activity ping — used to show online/offline presence to admins
    lastSeen: { type: Date, default: null },
    // Offboarding: a deactivated user keeps their history but cannot log in
    active: { type: Boolean, default: true },
    deactivatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Hash password before saving if it changed.
// NOTE: Mongoose 9 async middleware resolves on return — no `next` callback.
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = function (entered) {
  return bcrypt.compare(entered, this.password);
};

// Never leak the password hash to the client
userSchema.methods.toSafeJSON = function () {
  const { password, __v, ...rest } = this.toObject();
  return rest;
};

export default mongoose.model("User", userSchema);
