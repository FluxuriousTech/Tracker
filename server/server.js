import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import mongoSanitize from "express-mongo-sanitize";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import taskRoutes from "./routes/tasks.js";
import teamRoutes from "./routes/teams.js";
import workLogRoutes from "./routes/worklogs.js";
import leaveRoutes from "./routes/leaves.js";
import commentRoutes from "./routes/comments.js";
import notificationRoutes from "./routes/notifications.js";
import passwordRequestRoutes from "./routes/passwordRequests.js";
import roleRoutes from "./routes/roles.js";
import leadRoutes from "./routes/leads.js";
import prospectingRoutes from "./routes/prospecting.js";

dotenv.config();

// Safety net: a stray rejection should log, not take the whole server down.
process.on("unhandledRejection", (err) => console.error("UnhandledRejection:", err));

await connectDB();

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // behind Render's proxy: use X-Forwarded-For for real client IP

// --- Security headers (CSP tuned for the SPA + Google Fonts) ---
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: { maxAge: 15552000, includeSubDomains: true },
  })
);

// --- CORS allowlist (token-based API, no cookies) ---
const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .concat([
    "http://localhost:5173",
    "https://tracker-n7hj.onrender.com",
    "https://tracker.fluxurioustech.com",
    "https://portal.fluxurioustech.com",
  ]);
app.use(
  cors({
    origin(origin, cb) {
      // same-origin / server-to-server requests send no Origin header → allow
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("Not allowed by CORS"));
    },
  })
);

app.use(express.json({ limit: "3mb" }));
app.use(mongoSanitize()); // strip $ and . from req.body/params/query → blocks NoSQL operator injection

// --- Rate limiting: strict on auth (brute-force), looser on the rest ---
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please wait a few minutes and try again." },
});
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => res.json({ status: "Fluxurious Tech Portal API running" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/worklogs", workLogRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api", commentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/password-requests", passwordRequestRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/prospecting", prospectingRoutes);

// ---- Serve the built React app in production (single-service deploy) ----
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(__dirname, "../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback: any non-API route returns index.html
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

// Fallback error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Server error" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 API listening on http://localhost:${PORT}`));
