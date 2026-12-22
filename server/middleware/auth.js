import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Verifies the JWT and attaches the user to req.user
export async function protect(req, res, next) {
  let token;
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    token = header.split(" ")[1];
  }
  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) return res.status(401).json({ message: "User no longer exists" });
    if (user.active === false)
      return res.status(403).json({ message: "Account deactivated" });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
}

// Allows only admins past this point
export function adminOnly(req, res, next) {
  if (req.user && req.user.role === "admin") return next();
  return res.status(403).json({ message: "Admin access required" });
}

// True if the user is an admin, or is on the Sales team
// (designation "Sales" or a team named "Sales").
export function isSalesOrAdmin(user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (/sales/i.test(user.designation || "")) return true;
  const teamName = user.team?.name || "";
  if (/sales/i.test(teamName)) return true;
  return false;
}

// Gate: admins and Sales-team members only
export async function salesOnly(req, res, next) {
  try {
    if (req.user && req.user.role !== "admin" && req.user.team && typeof req.user.team !== "object") {
      await req.user.populate("team", "name");
    }
  } catch { /* ignore populate errors */ }
  if (isSalesOrAdmin(req.user)) return next();
  return res.status(403).json({ message: "Sales team access required" });
}
