import { Router } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import fs from "fs";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import User from "../models/User.js";
import NotificationPreference, { NOTIFICATION_PREFERENCE_KEYS } from "../models/NotificationPreference.js";
import Application from "../models/Application.js";
import Document from "../models/Document.js";
import StudentProfile from "../models/StudentProfile.js";
import { recordAudit } from "../services/audit.js";
import { notify } from "../services/notify.js";
import { sendEmailChangeOtp, verifyEmailChangeOtp } from "../src/utils/mail.js";
import { createToken } from "./authRoutes.js";

// Import dedicated controllers for each student portal page
import {
  studentOverviewController,
  studentProfileController,
  studentScholarshipsController,
  studentApplicationsController,
  studentDocumentsController,
  studentNotificationsController,
  studentAssistantController,
  handleDocUpload,
  studentDashboardCache,
  invalidateStudentCache,
} from "../controllers/student/index.js";

export { studentDashboardCache, invalidateStudentCache };

const router = Router();

// Rate limit: 120 requests per minute per student
const studentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  keyGenerator: (req) => String(req.userId || "anonymous"),
  message: {
    ok: false,
    error: "Rate limit exceeded. Please slow down.",
    message: "Rate limit exceeded. Please slow down.",
  },
});

// Stricter rate limit: 5 attempts per 15 minutes for password updates
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  keyGenerator: (req) => String(req.userId || req.ip),
  message: {
    ok: false,
    error: "Too many password attempts. Please try again in 15 minutes.",
    message: "Too many password attempts. Please try again in 15 minutes.",
  },
});

// Protect all /student routes and enforce private no-store caching
router.use(requireAuth, requireRole("student"), studentLimiter);
router.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

// ─── 1. OVERVIEW PAGE (studentOverviewController.js) ─────────────────────────
router.get("/dashboard", studentOverviewController.getOverview);
router.get("/overview", studentOverviewController.getOverview);
router.get("/counters", studentOverviewController.getCounters);

// ─── 2. MY PROFILE PAGE (studentProfileController.js) ────────────────────────
router.get("/profile", studentProfileController.getProfile);
router.put("/profile", studentProfileController.updateSection);
router.put("/profile/:section", studentProfileController.updateSection);
router.post("/profile/consent", studentProfileController.saveConsent);
router.get("/profile/history", studentProfileController.getProfileHistory);
router.get("/privacy/export", studentProfileController.exportProfileData);
router.get("/privacy/consents", studentProfileController.getConsents);
router.put("/privacy/consents", studentProfileController.updateConsent);

// ─── 3. MY SCHOLARSHIPS PAGE (studentScholarshipsController.js) ──────────────
router.get("/scholarships", studentScholarshipsController.getScholarships);
router.get("/scholarships/compare", studentScholarshipsController.compareScholarships);
router.get("/scholarships/:id/eligibility", studentScholarshipsController.getScholarshipById);
router.get("/scholarships/:id/checklist", studentScholarshipsController.getChecklist);
router.post("/saved-scholarships", studentScholarshipsController.saveScholarship);
router.delete("/saved-scholarships/:scholarshipId", studentScholarshipsController.unsaveScholarship);
router.get("/saved-scholarships", studentScholarshipsController.getSavedScholarships);
router.post("/scholarships/:id/save", studentScholarshipsController.saveScholarship);
router.delete("/scholarships/:id/save", studentScholarshipsController.unsaveScholarship);

// ─── 4. APPLICATIONS PAGE (studentApplicationsController.js) ─────────────────
router.get("/applications", studentApplicationsController.getApplications);
router.get("/applications/:id", studentApplicationsController.getApplicationById);
router.post("/applications", studentApplicationsController.createOrResumeDraft);
router.put("/applications/:id", studentApplicationsController.saveDraft);
router.get("/applications/:id/readiness", studentApplicationsController.checkReadiness);
router.post("/applications/:id/submit", studentApplicationsController.submitApplication);
router.post("/applications/:id/withdraw", studentApplicationsController.withdrawApplication);

// ─── 5. DOCUMENTS PAGE (studentDocumentsController.js) ───────────────────────
router.get("/documents/types", studentDocumentsController.getDocumentTypes);
router.get("/documents", studentDocumentsController.getDocuments);
router.post("/documents/upload", handleDocUpload, studentDocumentsController.uploadDocument);
router.post("/documents", handleDocUpload, studentDocumentsController.uploadDocument);
router.get("/documents/:id/history", studentDocumentsController.getDocumentHistory);
router.post("/documents/:id/confirm", studentDocumentsController.confirmExtraction);
router.delete("/documents/:id", studentDocumentsController.deleteDocument);
router.get("/documents/:id/file", studentDocumentsController.serveDocumentFile);

// ─── 6. NOTIFICATIONS PAGE (studentNotificationsController.js) ───────────────
router.get("/notifications", studentNotificationsController.getNotifications);
router.patch("/notifications/:id/read", studentNotificationsController.markOneRead);
router.post("/notifications/read-all", studentNotificationsController.markAllRead);
router.patch("/notifications/read-all", studentNotificationsController.markAllRead);
router.delete("/notifications/:id", studentNotificationsController.deleteNotification);

// ─── 7. ASK AI / QUESTIONS PAGE (studentAssistantController.js) ──────────────
router.post("/ask", studentAssistantController.askQuestion);
router.post("/scholarships/:id/ask", studentAssistantController.askQuestion);
router.get("/questions", studentAssistantController.getQuestionHistory);
router.delete("/questions/:id", studentAssistantController.deleteQuestion);

// ─── 8. ACCOUNT & SECURITY SETTINGS ──────────────────────────────────────────
// GET /student/account - Get current account status
router.get("/account", async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-passwordHash");
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });
    const accountObj = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      provider: user.provider,
      lastLoginAt: user.lastLoginAt || null,
      createdAt: user.createdAt,
    };
    return res.json({
      ok: true,
      ...accountObj,
      account: accountObj,
    });
  } catch (err) {
    console.error("Get student account error:", err);
    return res.status(500).json({ ok: false, error: "Failed to load account details." });
  }
});

// PATCH /student/account - Update basic profile details (e.g. name)
router.patch("/account", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    if (name.length < 2) {
      return res.status(400).json({ ok: false, error: "Name must be at least 2 characters." });
    }
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });
    const oldName = user.name;
    user.name = name;
    await user.save();

    await recordAudit({
      actorId: user._id,
      action: "user.update_name",
      targetType: "User",
      targetId: user._id.toString(),
      details: { oldName, newName: name },
      ip: req.ip,
    }).catch(() => {});

    return res.json({
      ok: true,
      message: "Account updated successfully.",
      account: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
        provider: user.provider,
        lastLoginAt: user.lastLoginAt || null,
      },
    });
  } catch (err) {
    console.error("Update student account error:", err);
    return res.status(500).json({ ok: false, error: "Failed to update account." });
  }
});

// POST /student/account/password - Change password with verification
router.post("/account/password", passwordLimiter, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });

    if (user.provider === "google" || !user.passwordHash) {
      return res.status(400).json({
        ok: false,
        error: "This account uses Google sign-in. Passwords cannot be set or changed directly.",
      });
    }

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ ok: false, error: "Current password and new password are required." });
    }

    if (String(newPassword).length < 8) {
      return res.status(400).json({ ok: false, error: "New password must be at least 8 characters long." });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ ok: false, error: "Current password is incorrect." });
    }

    if (String(currentPassword) === String(newPassword)) {
      return res.status(400).json({ ok: false, error: "New password must be different from current password." });
    }

    user.passwordHash = await bcrypt.hash(String(newPassword), 12);
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    await user.save();

    const token = createToken(user._id.toString(), user.role, user.tokenVersion);
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    await notify({
      userId: user._id,
      key: "security",
      title: "Password Changed",
      message: "Your account password was successfully updated.",
    }).catch(() => {});

    await recordAudit({
      actorId: user._id,
      action: "password.change",
      targetType: "User",
      targetId: user._id.toString(),
      ip: req.ip,
    }).catch(() => {});

    return res.json({ ok: true, message: "Password updated successfully." });
  } catch (err) {
    console.error("Change student password error:", err);
    return res.status(500).json({ ok: false, error: "Failed to update password." });
  }
});

// POST /student/account/logout-all - Invalidate all active sessions
router.post("/account/logout-all", async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });

    user.tokenVersion = (user.tokenVersion || 1) + 1;
    await user.save();

    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    await recordAudit({
      actorId: user._id,
      action: "session.logout_all",
      targetType: "User",
      targetId: user._id.toString(),
      ip: req.ip,
    }).catch(() => {});

    return res.json({ ok: true, message: "Logged out from all devices successfully." });
  } catch (err) {
    console.error("Logout all devices error:", err);
    return res.status(500).json({ ok: false, error: "Failed to log out all devices." });
  }
});

// POST /student/account/email - Initiate email change request
router.post("/account/email", async (req, res) => {
  try {
    const newEmail = String(req.body.newEmail || req.body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({ ok: false, error: "Please enter a valid email address." });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });

    if (newEmail === user.email.toLowerCase()) {
      return res.status(400).json({ ok: false, error: "New email must be different from current email." });
    }

    const result = await sendEmailChangeOtp({ email: newEmail, ip: req.ip });
    if (!result.ok) {
      return res.status(result.status).json({
        ok: false,
        error: result.error,
        ...(result.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      });
    }

    return res.json({
      ok: true,
      message: `Verification code sent to ${newEmail}.`,
      expiresInSeconds: result.expiresInSeconds,
      resendAfterSeconds: result.resendAfterSeconds,
    });
  } catch (err) {
    console.error("Student change email request error:", err);
    return res.status(500).json({ ok: false, error: "Failed to initiate email change." });
  }
});

// POST /student/account/email/confirm - Confirm email change OTP
router.post("/account/email/confirm", async (req, res) => {
  try {
    const code = String(req.body.code || "").trim();
    const newEmail = String(req.body.newEmail || req.body.email || "").trim().toLowerCase();

    if (!code || code.length !== 6 || !newEmail) {
      return res.status(400).json({ ok: false, error: "Valid 6-digit code and new email are required." });
    }

    const result = await verifyEmailChangeOtp({ email: newEmail, code });
    if (!result.verified) {
      return res.status(result.status).json({
        ok: false,
        error: result.error,
        ...(result.attemptsRemaining !== undefined
          ? { attemptsRemaining: result.attemptsRemaining }
          : {}),
      });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ ok: false, error: "User not found." });

    const oldEmail = user.email;
    user.email = newEmail;
    user.emailVerified = true;
    await user.save();

    await recordAudit({
      actorId: user._id,
      action: "user.update_email",
      targetType: "User",
      targetId: user._id.toString(),
      details: { oldEmail, newEmail },
      ip: req.ip,
    }).catch(() => {});

    return res.json({ ok: true, message: "Email updated successfully.", email: user.email });
  } catch (err) {
    console.error("Student confirm email change error:", err);
    return res.status(500).json({ ok: false, error: "Failed to confirm email change." });
  }
});

// GET /student/account/preferences - Get notification preferences
router.get("/account/preferences", async (req, res) => {
  try {
    const existing = await NotificationPreference.find({ userId: req.userId });
    const prefMap = {};
    for (const p of existing) {
      prefMap[p.key] = { inApp: p.inApp, email: p.email };
    }

    const preferences = NOTIFICATION_PREFERENCE_KEYS.map((key) => ({
      key,
      inApp: prefMap[key]?.inApp !== undefined ? prefMap[key].inApp : true,
      email: prefMap[key]?.email !== undefined ? prefMap[key].email : true,
    }));

    return res.json({ ok: true, preferences });
  } catch (err) {
    console.error("Get preferences error:", err);
    return res.status(500).json({ ok: false, error: "Failed to load preferences." });
  }
});

// PUT /student/account/preferences - Update notification preferences
router.put("/account/preferences", async (req, res) => {
  try {
    const rawPreferences = req.body.preferences;
    if (!rawPreferences) {
      return res.status(400).json({ ok: false, error: "Preferences payload required." });
    }

    let items = [];
    if (Array.isArray(rawPreferences)) {
      items = rawPreferences;
    } else if (typeof rawPreferences === "object") {
      items = Object.entries(rawPreferences).map(([key, val]) => ({
        key,
        inApp: val.inApp,
        email: val.email,
      }));
    }

    const updated = [];
    for (const item of items) {
      if (!NOTIFICATION_PREFERENCE_KEYS.includes(item.key)) continue;
      const inApp = item.inApp !== undefined ? Boolean(item.inApp) : true;
      const email = item.email !== undefined ? Boolean(item.email) : true;

      const record = await NotificationPreference.findOneAndUpdate(
        { userId: req.userId, key: item.key },
        { inApp, email },
        { upsert: true, new: true }
      );
      updated.push({ key: record.key, inApp: record.inApp, email: record.email });
    }

    return res.json({ ok: true, message: "Preferences updated successfully.", preferences: updated });
  } catch (err) {
    console.error("Update preferences error:", err);
    return res.status(500).json({ ok: false, error: "Failed to update preferences." });
  }
});

// POST /student/account/delete - Soft delete student account
router.post("/account/delete", async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ ok: false, message: "Password is required to delete your account." });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ ok: false, message: "User not found." });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash || "");
    if (!validPassword) {
      return res.status(401).json({ ok: false, message: "Incorrect password." });
    }

    const activeApps = await Application.find({
      studentId: req.userId,
      status: { $in: ["submitted", "under_review", "needs_action"] },
    });

    if (activeApps.length > 0) {
      return res.status(400).json({
        ok: false,
        message: "Cannot delete account with active applications. Please withdraw open applications first.",
      });
    }

    const anonHash = crypto.randomBytes(8).toString("hex");
    user.status = "deleted";
    user.role = "deactivated";
    user.deletionRequestedAt = new Date();
    user.email = `deleted-${anonHash}@deleted.local`;
    user.name = "Deleted Student";
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    user.passwordHash = "DELETED";
    await user.save();

    invalidateStudentCache(req.userId);
    res.clearCookie("token");

    return res.json({
      ok: true,
      message: "Account deleted and personal data anonymized successfully.",
    });
  } catch (err) {
    console.error("Account delete error:", err);
    return res.status(500).json({ ok: false, message: "Failed to delete account." });
  }
});

export default router;
