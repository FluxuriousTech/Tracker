import Notification from "../models/Notification.js";
import User from "../models/User.js";

// Notify a single user
export async function notify(userId, { type, text, link }) {
  if (!userId) return;
  try {
    await Notification.create({ user: userId, type, text, link });
  } catch (e) {
    console.error("notify error:", e.message);
  }
}

// Notify every admin (optionally excluding one user id)
export async function notifyAdmins({ type, text, link }, exceptId) {
  try {
    const admins = await User.find({ role: "admin" }).select("_id");
    const docs = admins
      .filter((a) => !exceptId || !a._id.equals(exceptId))
      .map((a) => ({ user: a._id, type, text, link }));
    if (docs.length) await Notification.insertMany(docs);
  } catch (e) {
    console.error("notifyAdmins error:", e.message);
  }
}
