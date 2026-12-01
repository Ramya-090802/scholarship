import mongoose from "mongoose";
import Application from "../../models/Application.js";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Notification from "../../models/Notification.js";
import ApplicationHistory from "../../models/ApplicationHistory.js";
import ApplicationEvaluation from "../../models/ApplicationEvaluation.js";
import { recordAudit } from "../../services/audit.js";
import {
  checkApplicationReadiness,
  submitApplication,
  withdrawApplication,
  determineNextStep,
} from "../../services/applications.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

/**
 * Controller for Student Applications Page
 */
export const studentApplicationsController = {
  /**
   * GET /api/student/applications & /api/applications/my
   * Lists student applications with status filtering
   */
  async getApplications(req, res) {
    res.set("Cache-Control", "private, no-store");
    const userId = String(req.userId || req.user?._id);
    const statusFilter = req.query.status || "all";

    try {
      const query = {
        $or: [{ studentId: userId }, { userId }],
      };

      if (statusFilter && statusFilter !== "all") {
        query.status = statusFilter;
      }

      const rawApps = await Application.find(query)
        .populate("scholarshipId", "title provider amount deadline description")
        .sort({ updatedAt: -1, createdAt: -1 })
        .lean();

      const mapped = rawApps.map((a) => {
        const s = a.scholarshipId || {};
        return {
          _id: String(a._id),
          id: String(a._id),
          scholarshipId: s._id ? String(s._id) : a.scholarshipId,
          scholarshipTitle: a.scholarshipTitle || s.title || "Scholarship Scheme",
          provider: a.provider || s.provider || "Scholarship Provider",
          amount: s.amount ? `₹${Number(s.amount).toLocaleString("en-IN")}` : "₹50,000/year",
          deadline: s.deadline || null,
          submittedAt: a.submittedAt || (a.status !== "draft" ? a.createdAt : null),
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
          status: a.status || "draft",
          documents: a.documents || [],
          answers: a.answers || {},
          timeline: a.timeline || [
            {
              status: a.status || "draft",
              timestamp: a.submittedAt || a.createdAt,
              note: a.status === "submitted" ? "Application submitted successfully" : "Application created",
            },
          ],
          eligibilityResult: a.eligibilityResult || null,
        };
      });

      return res.json({
        ok: true,
        applications: mapped,
        total: mapped.length,
        count: mapped.length,
      });
    } catch (err) {
      console.error("Get student applications error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch applications." });
    }
  },

  /**
   * GET /api/student/applications/:id
   */
  async getApplicationById(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;

      const application = await Application.findOne({
        _id: id,
        $or: [{ studentId: userId }, { userId }],
      })
        .populate("scholarshipId")
        .lean();

      if (!application) {
        return res.status(404).json({ ok: false, message: "Application not found." });
      }

      return res.json({ ok: true, application });
    } catch (err) {
      console.error("Get application by ID error:", err);
      return res.status(500).json({ ok: false, message: "Failed to load application details." });
    }
  },

  /**
   * POST /api/student/applications
   * Creates or resumes an application draft
   */
  async createOrResumeDraft(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { scholarshipId, documents, eligibilityResult, answers } = req.body;

      if (!scholarshipId) {
        return res.status(400).json({ ok: false, message: "scholarshipId is required." });
      }

      const scholarship = await Scholarship.findById(scholarshipId);
      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      // Check existing application
      let application = await Application.findOne({
        $or: [{ studentId: userId }, { userId }],
        scholarshipId,
        status: { $in: ["draft", "submitted", "under_review", "approved", "awarded"] },
      });

      if (application) {
        if (application.status === "draft") {
          if (answers) application.answers = { ...application.answers, ...answers };
          if (documents) application.documents = documents;
          await application.save();
        }
        return res.status(200).json({ ok: true, application, isExisting: true });
      }

      const newApp = await Application.create({
        studentId: userId,
        userId,
        scholarshipId,
        providerId: scholarship.providerId || null,
        status: "draft",
        documents: documents || [],
        answers: answers || {},
        eligibilityResult: eligibilityResult || null,
        timeline: [{ status: "draft", timestamp: new Date(), note: "Draft created" }],
      });

      await recordAudit({
        userId,
        action: "application_draft_created",
        entityType: "Application",
        entityId: newApp._id,
        req,
      }).catch(() => {});

      invalidateStudentCache(userId);
      return res.status(201).json({ ok: true, application: newApp, isExisting: false });
    } catch (err) {
      console.error("Create draft error:", err);
      return res.status(500).json({ ok: false, message: "Failed to create application draft." });
    }
  },

  /**
   * PUT /api/student/applications/:id
   * Save changes to application draft
   */
  async saveDraft(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;
      const { answers, documents } = req.body;

      const application = await Application.findOne({
        _id: id,
        $or: [{ studentId: userId }, { userId }],
      });

      if (!application) {
        return res.status(404).json({ ok: false, message: "Application not found." });
      }

      if (application.status !== "draft") {
        return res.status(400).json({ ok: false, message: "Only draft applications can be edited." });
      }

      if (answers) application.answers = { ...application.answers, ...answers };
      if (documents) application.documents = documents;
      application.updatedAt = new Date();

      await application.save();
      invalidateStudentCache(userId);

      return res.json({ ok: true, application, message: "Draft saved successfully." });
    } catch (err) {
      console.error("Save draft error:", err);
      return res.status(500).json({ ok: false, message: "Failed to save draft." });
    }
  },

  /**
   * GET /api/student/applications/:id/readiness
   */
  async checkReadiness(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;

      const application = await Application.findOne({
        _id: id,
        $or: [{ studentId: userId }, { userId }],
      }).populate("scholarshipId");

      if (!application) {
        return res.status(404).json({ ok: false, message: "Application not found." });
      }

      const readiness = await checkApplicationReadiness(application);
      return res.json({ ok: true, readiness });
    } catch (err) {
      console.error("Check readiness error:", err);
      return res.status(500).json({ ok: false, message: "Failed to check readiness." });
    }
  },

  /**
   * POST /api/student/applications/:id/submit
   */
  async submitApplication(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;

      const application = await Application.findOne({
        _id: id,
        $or: [{ studentId: userId }, { userId }],
      }).populate("scholarshipId");

      if (!application) {
        return res.status(404).json({ ok: false, message: "Application not found." });
      }

      if (application.status !== "draft" && application.status !== "needs_action") {
        return res.status(400).json({ ok: false, message: "Application has already been submitted." });
      }

      application.status = "submitted";
      application.submittedAt = new Date();
      application.timeline.push({
        status: "submitted",
        timestamp: new Date(),
        note: "Application submitted by student",
      });

      await application.save();

      // Create notification for student
      await Notification.create({
        userId,
        title: "Application Submitted",
        message: `Your application for "${application.scholarshipId?.title || "Scholarship"}" has been successfully submitted and is under review.`,
        type: "application",
        read: false,
      }).catch(() => {});

      await recordAudit({
        userId,
        action: "application_submitted",
        entityType: "Application",
        entityId: application._id,
        req,
      }).catch(() => {});

      invalidateStudentCache(userId);

      return res.json({
        ok: true,
        message: "Application submitted successfully!",
        application,
      });
    } catch (err) {
      console.error("Submit application error:", err);
      return res.status(500).json({ ok: false, message: "Failed to submit application." });
    }
  },

  /**
   * POST /api/student/applications/:id/withdraw
   */
  async withdrawApplication(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;
      const { reason } = req.body;

      const application = await Application.findOne({
        _id: id,
        $or: [{ studentId: userId }, { userId }],
      });

      if (!application) {
        return res.status(404).json({ ok: false, message: "Application not found." });
      }

      application.status = "withdrawn";
      application.withdrawalReason = reason || "Withdrawn by student";
      application.timeline.push({
        status: "withdrawn",
        timestamp: new Date(),
        note: reason ? `Withdrawn: ${reason}` : "Withdrawn by student",
      });

      await application.save();
      invalidateStudentCache(userId);

      return res.json({ ok: true, message: "Application withdrawn successfully." });
    } catch (err) {
      console.error("Withdraw application error:", err);
      return res.status(500).json({ ok: false, message: "Failed to withdraw application." });
    }
  },
};

export default studentApplicationsController;
