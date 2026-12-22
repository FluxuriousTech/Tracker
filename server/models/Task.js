import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    // Human-readable task ID, e.g. FTX-001
    code: { type: String, unique: true, sparse: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    // Kanban column
    status: {
      type: String,
      enum: ["todo", "inprogress", "review", "done"],
      default: "todo",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    // Employee the task is assigned to
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Who created it
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    dueDate: { type: Date, default: null },
    // Ordering within a column (lower = higher up)
    order: { type: Number, default: 0 },
    tags: [{ type: String }],
    // Pending status-change request (set by an employee, cleared on admin decision)
    pendingStatus: {
      type: String,
      enum: ["todo", "inprogress", "review", "done", null],
      default: null,
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    requestedAt: { type: Date, default: null },
    // Set when the task first moves to "done" (used for on-time delivery metrics)
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Task", taskSchema);
