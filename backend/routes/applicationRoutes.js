import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import Application from "../models/Application.js";
import AuditLog from "../models/AuditLog.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import StudentProfile from "../models/StudentProfile.js";
import Scholarship from "../models/Scholarship.js";
import Document from "../models/Document.js";
import ApplicationEvaluation from "../models/ApplicationEvaluation.js";
import ApplicationHistory from "../models/ApplicationHistory.js";
import { invalidateStudentCache } from "./studentRoutes.js";
import { recordAudit } from "../services/audit.js";
import {
  validateApplicationAnswers,
  checkApplicationReadiness,
  submitApplication,
  withdrawApplication,
  determineNextStep,
} from "../services/applications.js";

const router = Router();

// All routes require authentication
router.use(requireAuth);

router.use(async (req, res, next) => {
  try {
    if (!req.user && req.userId) {
      req.user = await User.findById(req.userId).select("-passwordHash");
    }
    next();
  } catch (err) {
    next(err);
  }
});

// ── POST /api/applications ─────────────────────────────────────────────────
// Create a new application draft or return existing draft (student only, Section 5.1 & 5.2)
router.post(
  "/",
  requireRole("student"),
  async (req, res) => {
    try {
      const { scholarshipId, documents, eligibilityResult, answers } = req.body;

      if (!scholarshipId) {
        return res.status(400).json({ message: "scholarshipId is required." });
      }

      const initialStatus = req.body.status || "draft";

      // Unverified students can fill profile but cannot submit applications
      if (initialStatus === "submitted" && !req.user.emailVerified) {
        return res.status(403).json({
          message: "Email verification required to submit applications.",
          error: "Email verification required to submit applications.",
          code: "email_not_verified"
        });
      }

      // Check for active application (Section 5.1):
      // draft, submitted, under_review, needs_action count as active.
      const activeApp = await Application.findOne({
        studentId: req.user._id,
        scholarshipId,
        status: { $in: ["draft", "submitted", "under_review", "needs_action"] }
      });

      if (activeApp) {
        if (activeApp.status === "draft") {
          if (initialStatus === "submitted") {
            activeApp.status = "submitted";
            activeApp.submittedAt = new Date();
            if (answers) activeApp.answers = answers;
            if (documents) activeApp.documents = documents;
            if (req.body.notes) activeApp.notes = req.body.notes;
            await activeApp.save();
            invalidateStudentCache(req.user._id);

            await ApplicationHistory.create({
              applicationId: activeApp._id,
              fromStatus: "draft",
              toStatus: "submitted",
              actorId: req.user._id,
              actorRole: "student",
              note: "Application draft submitted"
            }).catch(() => {});

            await Notification.create({
              userId: req.user._id,
              type: "application_submitted",
              title: "Application Submitted Successfully",
              message: `Your application has been submitted and is now under review.`,
              data: { applicationId: activeApp._id, scholarshipId: activeApp.scholarshipId }
            }).catch(() => {});

            await recordAudit({
              actorId: req.user._id,
              action: "application.submit",
              targetType: "Application",
              targetId: activeApp._id.toString(),
              ip: req.ip
            }).catch(() => {});

            return res.status(200).json({ application: activeApp, message: "Application submitted successfully." });
          }
          return res.status(200).json({
            application: activeApp,
            isExisting: true
          });
        }
        return res.status(409).json({
          message: "You already have an active application for this scholarship.",
          code: "active_application_exists",
          applicationId: activeApp._id
        });
      }

      // Check scholarship status & deadline (Section 5.1 & 5.4)
      const scholarship = await Scholarship.findById(scholarshipId);
      if (!scholarship) {
        return res.status(404).json({ message: "Scholarship not found." });
      }

      if (
        scholarship.status !== "published" ||
        scholarship.isActive === false ||
        (scholarship.deadline && new Date(scholarship.deadline) < new Date())
      ) {
        return res.status(400).json({
          message: "Scholarship is no longer active or accepting applications.",
          code: "scholarship_closed"
        });
      }

      const [profile, userDocs] = await Promise.all([
        StudentProfile.findOne({ userId: req.user._id }),
        Document.find({ userId: req.user._id }),
      ]);

      const appDocs = (userDocs || []).map((d) => ({
        name: d.name || d.originalName || d.type,
        url: d.fileUrl || d.url || "",
        verified: d.status === "verified",
        verifyStatus: d.status,
      }));

      const applicationDocuments = (userDocs || []).map((d) => ({
        documentId: d._id,
        version: d.version || 1,
        type: d.type,
        originalName: d.originalName || d.name,
        status: d.status,
        verified: d.status === "verified",
      }));

      const application = await Application.create({
        studentId: req.user._id,
        scholarshipId,
        status: initialStatus,
        answers: answers || {},
        documents: documents && documents.length > 0 ? documents : appDocs,
        applicationDocuments: applicationDocuments,
        profileSnapshot: profile ? (profile.toObject ? profile.toObject() : profile) : null,
        notes: req.body.notes || req.body.statementOfPurpose || "",
        eligibilityResult: eligibilityResult || {},
        submittedAt: initialStatus === "submitted" ? new Date() : undefined
      });

      if (initialStatus === "submitted") {
        await Notification.create({
          userId: req.user._id,
          type: "application_submitted",
          title: "Application Submitted Successfully",
          message: `Your application for "${scholarship.title}" has been submitted and is now under review.`,
          data: { applicationId: application._id, scholarshipId: scholarship._id }
        }).catch(() => {});
      }

      await ApplicationHistory.create({
        applicationId: application._id,
        fromStatus: null,
        toStatus: initialStatus,
        actorId: req.user._id,
        actorRole: "student",
        note: initialStatus === "draft" ? "Application draft started" : "Application created and submitted"
      }).catch(() => {});

      await recordAudit({
        actorId: req.user._id,
        action: "application.create",
        targetType: "Application",
        targetId: application._id.toString(),
        ip: req.ip
      }).catch((err) => {
        console.warn("Audit record warning on application create:", err.message);
      });

      invalidateStudentCache(req.user._id);

      res.status(201).json({ application });
    } catch (error) {
      console.error("Create application error:", error);
      res.status(500).json({ message: "Failed to create application.", error: error.message });
    }
  }
);

// ── PUT /api/applications/:id (Autosave Answers & Documents - Section 5.2) ──
router.put(
  "/:id",
  requireRole("student"),
  async (req, res) => {
    try {
      const application = await Application.findById(req.params.id);
      if (!application) {
        return res.status(404).json({ message: "Application not found." });
      }

      if (application.studentId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: "Access denied." });
      }

      if (application.status !== "draft") {
        return res.status(400).json({
          message: "Only draft applications can be edited.",
          code: "application_not_draft"
        });
      }

      const { answers, documents, notes } = req.body;

      if (answers !== undefined) {
        const scholarship = await Scholarship.findById(application.scholarshipId);
        const qValidation = validateApplicationAnswers(scholarship?.applicationQuestions || [], answers);
        if (!qValidation.valid) {
          return res.status(400).json({
            message: qValidation.error,
            code: "invalid_answers",
            questionId: qValidation.questionId
          });
        }
        application.answers = answers;
      }

      if (documents !== undefined) {
        application.documents = documents;
      }

      if (notes !== undefined) {
        application.notes = notes;
      }

      application.version = (application.version || 1) + 1;
      await application.save();

      invalidateStudentCache(req.user._id);

      res.json({ application });
    } catch (error) {
      console.error("Autosave application error:", error);
      res.status(500).json({ message: "Failed to autosave application." });
    }
  }
);

// ── GET /api/applications/:id/readiness (Pre-submission Check - Section 5.4) ──
router.get(
  "/:id/readiness",
  requireRole("student"),
  async (req, res) => {
    try {
      const readiness = await checkApplicationReadiness(req.params.id, req.user._id);
      res.json({
        ready: readiness.ready,
        blockers: readiness.blockers,
        warnings: readiness.warnings
      });
    } catch (error) {
      console.error("Check readiness error:", error);
      const status = error.message.includes("not found") ? 404 : 400;
      res.status(status).json({ message: error.message });
    }
  }
);

// ── POST /api/applications/:id/submit (One-Transaction Submit - Section 5.5) ──
router.post(
  "/:id/submit",
  requireRole("student"),
  async (req, res) => {
    try {
      const result = await submitApplication(req.params.id, req.user._id, req.ip);
      if (!result.success) {
        return res.status(result.status || 400).json(result.error);
      }
      res.json({
        success: true,
        message: "Application submitted successfully.",
        application: result.application
      });
    } catch (error) {
      console.error("Submit application error:", error);
      res.status(500).json({ message: "Failed to submit application." });
    }
  }
);

// ── POST /api/applications/:id/withdraw (Student Withdrawal - Section 5.6) ──
router.post(
  "/:id/withdraw",
  requireRole("student"),
  async (req, res) => {
    try {
      const result = await withdrawApplication(req.params.id, req.user._id, req.body.reason, req.ip);
      if (!result.success) {
        return res.status(result.status || 400).json(result.error);
      }
      res.json({
        success: true,
        message: "Application withdrawn successfully.",
        application: result.application
      });
    } catch (error) {
      console.error("Withdraw application error:", error);
      res.status(500).json({ message: "Failed to withdraw application." });
    }
  }
);

// ── GET /api/applications/stats ───────────────────────────────────────────
// Admin-only aggregate stats (must be before /:id)
router.get(
  "/stats",
  requireRole("admin", "superadmin"),
  async (req, res) => {
    try {
      const total = await Application.countDocuments();

      const byStatusRaw = await Application.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]);

      const byStatus = {};
      for (const row of byStatusRaw) {
        byStatus[row._id] = row.count;
      }

      res.json({ total, byStatus });
    } catch (error) {
      console.error("Application stats error:", error);
      res.status(500).json({ message: "Failed to fetch stats." });
    }
  }
);

// ── GET /api/applications/my ──────────────────────────────────────────────
// Current student's applications
router.get(
  "/my",
  requireRole("student"),
  async (req, res) => {
    try {
      const applications = await Application.find({ studentId: req.user._id })
        .populate("scholarshipId", "title deadline provider")
        .sort({ updatedAt: -1 });

      res.json({ applications });
    } catch (error) {
      console.error("My applications error:", error);
      res.status(500).json({ message: "Failed to fetch applications." });
    }
  }
);

// ── GET /api/applications/scholarship/:scholarshipId ─────────────────────
// All apps for a scholarship (provider / admin)
router.get(
  "/scholarship/:scholarshipId",
  requireRole("provider", "admin", "superadmin"),
  async (req, res) => {
    try {
      const applications = await Application.find({
        scholarshipId: req.params.scholarshipId
      })
        .populate("studentId", "name email")
        .sort({ submittedAt: -1 });

      res.json({ applications });
    } catch (error) {
      console.error("Scholarship applications error:", error);
      res.status(500).json({ message: "Failed to fetch applications." });
    }
  }
);

// ── GET /api/applications/:id ─────────────────────────────────────────────
// Single application detail with role-based field filtering (Least Privilege)
router.get("/:id", async (req, res) => {
  try {
    const application = await Application.findById(req.params.id)
      .populate("scholarshipId")
      .populate("studentId", "name email")
      .populate("reviewedBy", "name email");

    if (!application) {
      return res.status(404).json({ message: "Application not found." });
    }

    const role = req.user.role;
    const userId = req.user._id.toString();
    const studentOwnerId = (application.studentId?._id || application.studentId).toString();
    const isOwner = studentOwnerId === userId;

    // 1. Students may only see their own
    if (role === "student" && !isOwner) {
      return res.status(403).json({ message: "Access denied." });
    }

    // 2. Providers: must own the scholarship and receive only allowlisted fields (1.5)
    if (role === "provider") {
      const scholarship = application.scholarshipId;
      const isScholarshipOwner = scholarship && String(scholarship.createdBy) === userId;
      if (!isScholarshipOwner) {
        return res.status(403).json({ message: "Access denied. You do not own this scholarship." });
      }

      const [profile, documents, evaluation] = await Promise.all([
        StudentProfile.findOne({ userId: application.studentId?._id }).lean(),
        Document.find({ userId: application.studentId?._id }).select("type status verifiedAt").lean(),
        ApplicationEvaluation.findOne({ applicationId: application._id }).sort({ evaluatedAt: -1 }).lean(),
      ]);

      const isApprovedOrAwarded = ["approved", "awarded"].includes(application.status);
      const safeApplication = {
        _id: application._id,
        id: application._id,
        scholarshipId: {
          _id: scholarship._id,
          title: scholarship.title,
          deadline: scholarship.deadline,
          provider: scholarship.provider,
        },
        status: application.status,
        shortlisted: application.shortlisted || false,
        submittedAt: application.submittedAt || application.createdAt,
        createdAt: application.createdAt,
        applicant: {
          name: application.studentId?.name || "Student",
          institution: profile?.institution || null,
          course: profile?.course || null,
          level: profile?.educationLevel || null,
          state: profile?.state || null,
          category: profile?.category || null,
          marksPercentage: profile?.marksPercentage || null,
          familyIncome: scholarship?.maxFamilyIncome ? profile?.annualFamilyIncome || profile?.familyIncome : undefined,
        },
        documents: documents.map((d) => ({
          type: d.type,
          status: d.status,
          verified: d.status === "verified",
          verifiedAt: d.verifiedAt || null,
        })),
        eligibilitySnapshot: evaluation
          ? {
              status: evaluation.status,
              ruleVersion: evaluation.ruleVersion,
              conditions: evaluation.conditions,
              evaluatedAt: evaluation.evaluatedAt,
            }
          : null,
      };

      if (isApprovedOrAwarded) {
        safeApplication.contact = {
          email: application.studentId?.email,
          phone: profile?.mobile || profile?.contactNumber || null,
          address: profile?.address || null,
        };
      }

      return res.json({ application: safeApplication });
    }

    // 3. Verifiers: receive only document-related data, not the full profile
    if (role === "verifier") {
      const documents = await Document.find({ userId: application.studentId?._id })
        .select("type status verifiedAt originalName")
        .lean();

      return res.json({
        application: {
          _id: application._id,
          id: application._id,
          status: application.status,
          scholarshipId: {
            _id: application.scholarshipId?._id,
            title: application.scholarshipId?.title,
            deadline: application.scholarshipId?.deadline,
          },
          submittedAt: application.submittedAt || application.createdAt,
          documents,
        },
      });
    }

    // 4. Admin / Superadmin or Student owner: full application details
    res.json({ application });
  } catch (error) {
    console.error("Get application error:", error);
    res.status(500).json({ message: "Failed to fetch application." });
  }
});

// ── PATCH /api/applications/:id/status ───────────────────────────────────
// Update status (provider / admin) with optimistic concurrency support
router.patch(
  "/:id/status",
  requireRole("provider", "admin", "superadmin", "verifier"),
  async (req, res) => {
    try {
      const { status, rejectionReason, notes, expectedStatus, version } = req.body;

      const validStatuses = [
        "draft",
        "submitted",
        "under_review",
        "needs_action",
        "approved",
        "rejected",
        "awarded",
        "withdrawn"
      ];

      if (!validStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid status value." });
      }

      const update = {
        status,
        reviewedAt: new Date(),
        reviewedBy: req.user._id
      };

      if (rejectionReason) update.rejectionReason = rejectionReason;
      if (notes) update.notes = notes;

      // Optimistic concurrency check
      let query = { _id: req.params.id };
      if (expectedStatus !== undefined) {
        query.status = expectedStatus;
      }
      if (version !== undefined) {
        query.version = version;
      }

      const application = await Application.findOneAndUpdate(
        query,
        { $set: update, $inc: { version: 1 } },
        { new: true }
      ).populate("studentId", "name email");

      if (!application) {
        const existing = await Application.findById(req.params.id);
        if (!existing) {
          return res.status(404).json({ message: "Application not found." });
        }
        return res.status(409).json({
          error: "Application was modified concurrently by another user",
          code: "concurrency_conflict",
          currentStatus: existing.status,
          currentVersion: existing.version
        });
      }

      // Notify the student
      await Notification.create({
        userId: application.studentId._id,
        title: "Application Status Updated",
        message: `Your application status has been changed to: ${status}.`,
        type: "status",
        applicationId: application._id
      });

      await recordAudit({
        actorId: req.user._id,
        action: "application.status.update",
        targetType: "Application",
        targetId: application._id.toString(),
        details: { status, rejectionReason },
        ip: req.ip
      });

      if (application.studentId) {
        invalidateStudentCache(application.studentId._id || application.studentId);
      }

      res.json({ application });
    } catch (error) {
      console.error("Update status error:", error);
      res.status(500).json({ message: "Failed to update status." });
    }
  }
);

export default router;
