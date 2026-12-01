import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __serverFilename = fileURLToPath(import.meta.url);
const __serverDirname = path.dirname(__serverFilename);
dotenv.config();
dotenv.config({ path: path.resolve(__serverDirname, ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "backend/.env") });

import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";

// ─── API Routes (Single Source of Truth) ───────────────────────────────────────
import authRoutes from "./routes/authRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import providerRoutes from "./routes/providerRoutes.js";
import verifierRoutes from "./routes/verifierRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import scholarshipRoutes from "./routes/scholarshipRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import applicationRoutes from "./routes/applicationRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import publicRoutes from "./routes/publicRoutes.js";
import { runMigrations } from "./migrations/runner.js";
import { startCronJobs } from "./cron/index.js";

// ─── Dev-time env audit ───────────────────────────────────────────────────────
if (process.env.NODE_ENV !== "production") {
  const placeholderRe = /^your_|_here$|^change_this|^GOCSPX-your|^YOUR_/i;
  const googleVars = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];
  const bad = googleVars.filter(k => {
    const v = process.env[k];
    return !v || placeholderRe.test(v.trim());
  });
  if (bad.length) {
    console.warn(
      "\n⚠️  Google OAuth is NOT configured. Missing or placeholder values for:\n" +
      bad.map(k => `     ${k}`).join("\n") +
      "\n   → Edit backend/.env with real credentials from https://console.cloud.google.com" +
      `\n   → Register this redirect URI: ${process.env.BACKEND_URL || "http://localhost:5000"}/api/auth/callback/google\n`
    );
  }
}

const app = express();

const allowedOrigins = [
  process.env.CLIENT_ORIGIN || "http://localhost:3000",
  "http://localhost:3000",
  "http://localhost:5173"
];

app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
  credentials: true   // needed for cookies (oauth_state)
}));

app.use(cookieParser());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    status: "success",
    message: "Scholarship Navigator API is running"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/scholarships", scholarshipRoutes);
app.use("/api/v1/scholarships", scholarshipRoutes);
app.use("/api/recommendations", recommendationRoutes);
app.use("/api/v1/recommendations", recommendationRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/v1/documents", documentRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/v1/applications", applicationRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/verifier", verifierRoutes);
app.use("/api/v1/verifier", verifierRoutes);
app.use("/api/verification", verifierRoutes);
app.use("/api/v1/verification", verifierRoutes);
app.use("/api/provider", providerRoutes);
app.use("/api/v1/provider", providerRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/v1/public", publicRoutes);
app.use("/public", publicRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/v1/student", studentRoutes);

const PORT = process.env.PORT || 5000;

async function startServer() {
  await mongoose.connect(process.env.MONGODB_URI);

  console.log("MongoDB connected successfully");
  await runMigrations().catch(err => console.error("Migration runner warning:", err.message));
  startCronJobs();
  app.use((req, res, next) => {
    if (req.path.startsWith("/api")) {
      return res.status(404).json({ message: `API endpoint not found: ${req.method} ${req.originalUrl}` });
    }
    next();
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err instanceof Error && err.name === "MulterError") {
      return res.status(400).json({
        message: err.message
      });
    }

    if (
      err &&
      err.message === "Only JPG, JPEG and PNG images are allowed."
    ) {
      return res.status(400).json({
        message: err.message
      });
    }

    console.error("Express unhandled error:", err);
    res.status(err.status || 500).json({
      message: err.message || "An unexpected internal server error occurred.",
      error: err.message
    });
  });

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup error:", error.message);
  process.exit(1);
});
