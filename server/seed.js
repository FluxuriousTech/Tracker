import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import User from "./models/User.js";
import Task from "./models/Task.js";
import Team from "./models/Team.js";
import mongoose from "mongoose";

dotenv.config();
await connectDB();

async function seed() {
  // Create the admin if it doesn't exist
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@fluxurioustech.com").toLowerCase();
  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: process.env.ADMIN_NAME || "Admin",
      email: adminEmail,
      password: process.env.ADMIN_PASSWORD || "flux@admin123",
      role: "admin",
      designation: "Founder",
      avatarColor: "#5b4bd8",
    });
    console.log(`✅ Admin created: ${adminEmail} / ${process.env.ADMIN_PASSWORD || "flux@admin123"}`);
  } else {
    console.log(`ℹ️  Admin already exists: ${adminEmail}`);
  }

  // Add a couple of sample employees + tasks only if the DB is empty of employees
  const employeeCount = await User.countDocuments({ role: "employee" });
  if (employeeCount === 0) {
    // Create sample teams
    let [devTeam, salesTeam] = await Team.find().sort({ createdAt: 1 });
    if (!devTeam) devTeam = await Team.create({ name: "Development", color: "#5b4bd8", description: "Web & app builds" });
    if (!salesTeam) salesTeam = await Team.create({ name: "Sales & Growth", color: "#e08a2f", description: "Outreach & clients" });
    console.log("✅ Sample teams created: Development, Sales & Growth");

    const emps = await User.create([
      { name: "Riya Sharma", email: "riya@fluxurioustech.com", password: "flux1234", designation: "Frontend Developer", avatarColor: "#e0567a", team: devTeam._id },
      { name: "Arjun Mehta", email: "arjun@fluxurioustech.com", password: "flux1234", designation: "UI/UX Designer", avatarColor: "#2fa98c", team: devTeam._id },
      { name: "Sana Khan", email: "sana@fluxurioustech.com", password: "flux1234", designation: "Sales Executive", avatarColor: "#e08a2f", team: salesTeam._id },
    ]);
    console.log(`✅ ${emps.length} sample employees created (password: flux1234)`);

    await Task.create([
      { title: "Redesign client landing page", description: "New hero + pricing section", status: "inprogress", priority: "high", assignee: emps[0]._id, createdBy: admin._id, tags: ["web"] },
      { title: "Design mobile app wireframes", status: "todo", priority: "medium", assignee: emps[1]._id, createdBy: admin._id, tags: ["design"] },
      { title: "Follow up with 20 cold leads", status: "inprogress", priority: "high", assignee: emps[2]._id, createdBy: admin._id, tags: ["sales"] },
      { title: "QA the checkout flow", status: "review", priority: "medium", assignee: emps[0]._id, createdBy: admin._id, tags: ["web"] },
      { title: "Publish Q4 case study", status: "done", priority: "low", assignee: emps[1]._id, createdBy: admin._id },
    ]);
    console.log("✅ Sample tasks created");
  }

  await mongoose.connection.close();
  console.log("🌱 Seed complete");
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
