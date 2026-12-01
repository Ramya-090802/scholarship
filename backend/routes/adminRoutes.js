import { Router } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import { requireStepUp } from "../middleware/stepUp.js";
import User from "../models/User.js";
import Document from "../models/Document.js";
import { recordAudit } from "../services/audit.js";
import { formatError } from "../utils/pagination.js";

import {
  adminOverviewController,
  adminUsersController,
  adminScholarshipsController,
  adminAuditController,
  adminAnalyticsController,
  adminSettingsController,
  adminAccessRequestsController,
} from "../controllers/admin/index.js";

const router = Router();

// Protect all admin routes with auth and admin/superadmin role
router.use(requireAuth, requireRole("admin", "superadmin"));
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// ─── 1. OVERVIEW & VITAL METRICS ──────────────────────────────────────────────
router.get("/stats", adminOverviewController.getOverviewStats);
router.get("/system", adminOverviewController.getSystemHealth);

// ─── 2. USERS & ROLES MANAGEMENT ───────────────────────────────────────────────
router.get("/users", adminUsersController.getUsers);
router.get("/users/:id", adminUsersController.getUserDetail);
router.patch("/users/:id", adminUsersController.updateUser);
router.post("/users/:id/reset-password", adminUsersController.resetPassword);
router.post("/users/:id/force-logout", adminUsersController.forceLogout);

// Provider verification within Users & Roles
router.get("/providers", adminUsersController.getProviders);
router.post("/providers/:id/verify", adminUsersController.verifyProvider);
router.post("/providers/:id/suspend", adminUsersController.suspendProvider);

// ─── 3. SCHOLARSHIP CATALOG MANAGEMENT ─────────────────────────────────────────
router.get("/scholarships", adminScholarshipsController.getScholarships);
router.post("/scholarships/import", adminScholarshipsController.importScholarships);
router.post("/scholarships/:id/approve", adminScholarshipsController.approveScholarship);
router.post("/scholarships/:id/publish", adminScholarshipsController.approveScholarship);
router.post("/scholarships/:id/unpublish", adminScholarshipsController.unpublishScholarship);
router.post("/scholarships/:id/reject", adminScholarshipsController.unpublishScholarship);
router.post("/scholarships/:id/review", adminScholarshipsController.reviewScholarship);
router.delete("/scholarships/:id", adminScholarshipsController.deleteScholarship);

// ─── 4. TAMPER-EVIDENT AUDIT LEDGER ────────────────────────────────────────────
router.get("/audit", adminAuditController.getAuditLogs);
router.get("/audit/verify", adminAuditController.verifyChain);
router.get("/audit/export", adminAuditController.exportCSV);
router.get("/audit/export.csv", adminAuditController.exportCSV);
router.get("/audit/eligibility", adminAuditController.getEligibilityDecisionAudit);

// ─── 5. ANALYTICS & INSIGHTS ──────────────────────────────────────────────────
router.get("/analytics", adminAnalyticsController.getAnalytics);

// ─── 6. PLATFORM SETTINGS ─────────────────────────────────────────────────────
router.get("/settings", adminSettingsController.getSettings);
router.put("/settings", adminSettingsController.updateSettings);
router.post("/settings", adminSettingsController.updateSettings);

// ─── 7. ACCESS REQUESTS ───────────────────────────────────────────────────────
router.get("/access-requests", adminAccessRequestsController.getAccessRequests);
router.post("/access-requests/:id/review", adminAccessRequestsController.reviewAccessRequest);

// ─── 8. STEP-UP AUTHENTICATION ────────────────────────────────────────────────
router.post("/step-up", async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json(formatError("Password is required", "password_required"));
    }

    const user = await User.findById(req.user._id);
    if (!user || !user.passwordHash) {
      return res.status(401).json(formatError("Invalid credentials", "invalid_credentials"));
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      return res.status(401).json(formatError("Invalid password", "invalid_credentials"));
    }

    const secret = process.env.JWT_SECRET || "fallback_secret";
    const stepUpToken = jwt.sign({ userId: user._id.toString(), stepUp: true }, secret, { expiresIn: "5m" });

    res.cookie("step_up_token", stepUpToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 5 * 60 * 1000,
    });

    await recordAudit({
      actorId: user._id,
      action: "auth.step_up",
      targetType: "User",
      targetId: String(user._id),
      ip: req.ip,
    }).catch(() => null);

    return res.json({ ok: true, stepUpToken, expiresIn: 300 });
  } catch (error) {
    console.error("Step-up auth error:", error);
    return res.status(500).json(formatError("Step-up authentication failed", "step_up_failed"));
  }
});

// ─── 9. VERIFIERS STATS & FLAGGED DOCUMENTS ────────────────────────────────────
router.get("/verifiers/stats", async (req, res) => {
  try {
    const verifiers = await User.find({ role: "verifier" }).select("_id name email").lean();
    const now = new Date();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const verifierStats = await Promise.all(
      verifiers.map(async (v) => {
        const [activeClaims, reviewedToday, totalReviewed, totalApproved] = await Promise.all([
          Document.countDocuments({ assignedTo: v._id, claimExpiresAt: { $gt: now } }),
          Document.countDocuments({
            reviewedBy: v._id,
            updatedAt: { $gte: startOfDay },
            status: { $in: ["verified", "rejected", "reupload_requested"] },
          }),
          Document.countDocuments({
            reviewedBy: v._id,
            status: { $in: ["verified", "rejected", "reupload_requested"] },
          }),
          Document.countDocuments({ reviewedBy: v._id, status: "verified" }),
        ]);

        return {
          verifierId: v._id,
          name: v.name,
          email: v.email,
          activeClaims,
          reviewedToday,
          totalReviewed,
          approvalRate: totalReviewed > 0 ? Math.round((totalApproved / totalReviewed) * 100) : 100,
        };
      })
    );

    const [pendingCount, unassignedCount, overdueCount, flaggedCount] = await Promise.all([
      Document.countDocuments({ status: "pending", flagged: false }),
      Document.countDocuments({
        status: "pending",
        flagged: false,
        $or: [{ assignedTo: null }, { claimExpiresAt: { $lte: now } }],
      }),
      Document.countDocuments({ status: "pending", flagged: false, dueAt: { $lt: now } }),
      Document.countDocuments({ flagged: true }),
    ]);

    return res.json({
      ok: true,
      verifiers: verifierStats,
      queue: {
        pending: pendingCount,
        unassigned: unassignedCount,
        overdue: overdueCount,
        flagged: flaggedCount,
      },
    });
  } catch (error) {
    console.error("Admin verifiers stats error:", error);
    return res.status(500).json(formatError("Failed to fetch verifiers stats", "verifier_stats_failed"));
  }
});

router.get("/flagged-documents", async (req, res) => {
  try {
    const flaggedDocs = await Document.find({ flagged: true })
      .populate("userId", "name email")
      .populate("flaggedBy", "name email role")
      .sort({ flaggedAt: -1 })
      .lean();

    return res.json({ ok: true, count: flaggedDocs.length, documents: flaggedDocs });
  } catch (error) {
    console.error("Fetch flagged documents error:", error);
    return res.status(500).json(formatError("Failed to fetch flagged documents", "flagged_fetch_failed"));
  }
});

router.post("/flagged-documents/:id/clear", async (req, res) => {
  try {
    const { note } = req.body;
    if (!note || !note.trim()) {
      return res.status(400).json(formatError("A resolution note is required to clear a flagged document.", "missing_note"));
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json(formatError("Document not found.", "document_not_found"));
    }

    doc.flagged = false;
    doc.reviewNote = `Flag cleared by admin (${req.user.name}): ${note.trim()}`;
    doc.flagReason = null;
    doc.flaggedBy = null;
    doc.flaggedAt = null;
    await doc.save();

    await recordAudit({
      actorId: req.user._id,
      action: "document.flag_clear",
      targetType: "Document",
      targetId: String(doc._id),
      details: { resolutionNote: note.trim() },
      ip: req.ip,
    }).catch(() => null);

    return res.json({ ok: true, message: "Document flag cleared and document restored to verification queue.", document: doc });
  } catch (error) {
    console.error("Clear flag error:", error);
    return res.status(500).json(formatError("Failed to clear document flag", "clear_flag_failed"));
  }
});

export default router;
