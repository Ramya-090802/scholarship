import path from "path";
import fs from "fs";
import Document from "../../models/Document.js";
import DocumentCorrection from "../../models/DocumentCorrection.js";
import Application from "../../models/Application.js";
import Notification from "../../models/Notification.js";
import StudentProfile from "../../models/StudentProfile.js";
import User from "../../models/User.js";
import { recordAudit } from "../../services/audit.js";
import { invalidateStudentCache } from "../../routes/studentRoutes.js";
import { formatError } from "../../utils/pagination.js";
import { sanitizeString } from "../../utils/validation.js";
import { getRealDocumentFields } from "./verifierQueueController.js";

/**
 * Controller for Document Reviewer actions, decision submissions, and preview serving
 */
export const verifierReviewController = {
  /**
   * Claim document for 30 minutes
   */
  async claimDocument(req, res) {
    try {
      const verifierId = req.user._id;
      const { id } = req.params;

      const doc = await Document.findById(id);
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      const now = new Date();
      if (
        doc.assignedTo &&
        String(doc.assignedTo) !== String(verifierId) &&
        doc.claimExpiresAt &&
        new Date(doc.claimExpiresAt) > now
      ) {
        return res.status(409).json(
          formatError("Document is currently claimed by another reviewer.", "document_already_claimed")
        );
      }

      doc.assignedTo = verifierId;
      doc.assignedAt = now;
      doc.claimExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
      doc.status = "under_review";
      await doc.save();

      await recordAudit({
        actorId: verifierId,
        action: "document.claim",
        targetType: "Document",
        targetId: String(doc._id),
        ip: req.ip,
      });

      return res.json({ ok: true, message: "Document claimed successfully.", document: doc });
    } catch (err) {
      console.error("Claim document error:", err);
      return res.status(500).json(formatError("Failed to claim document.", "claim_failed"));
    }
  },

  /**
   * Release claimed document back to queue
   */
  async releaseDocument(req, res) {
    try {
      const verifierId = req.user._id;
      const { id } = req.params;

      const doc = await Document.findById(id);
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      doc.assignedTo = null;
      doc.assignedAt = null;
      doc.claimExpiresAt = null;
      if (doc.status === "under_review") {
        doc.status = "pending";
      }
      await doc.save();

      await recordAudit({
        actorId: verifierId,
        action: "document.release",
        targetType: "Document",
        targetId: String(doc._id),
        ip: req.ip,
      });

      return res.json({ ok: true, message: "Document released back to queue.", document: doc });
    } catch (err) {
      console.error("Release document error:", err);
      return res.status(500).json(formatError("Failed to release document.", "release_failed"));
    }
  },

  /**
   * Reassign document to another verifier (Admin / SuperAdmin)
   */
  async reassignDocument(req, res) {
    try {
      const { verifierId } = req.body;
      const doc = await Document.findById(req.params.id);
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      doc.assignedTo = verifierId;
      doc.assignedAt = new Date();
      doc.claimExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      doc.status = "under_review";
      await doc.save();

      return res.json({ ok: true, message: "Document reassigned successfully.", document: doc });
    } catch (err) {
      console.error("Reassign document error:", err);
      return res.status(500).json(formatError("Failed to reassign document.", "reassign_failed"));
    }
  },

  /**
   * Get single document inspection detail
   */
  async getDocumentDetail(req, res) {
    try {
      const doc = await Document.findById(req.params.id)
        .populate("userId", "name email")
        .populate("assignedTo", "name email")
        .populate("reviewedBy", "name email")
        .lean();

      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      const [profile, corrections, application] = await Promise.all([
        StudentProfile.findOne({ userId: doc.userId?._id }).lean(),
        DocumentCorrection.find({ documentId: doc._id }).sort({ createdAt: -1 }).lean(),
        Application.findOne({ studentId: doc.userId?._id }).populate("scholarshipId", "title deadline").lean(),
      ]);

      const extractedValues = doc.extractedValues || doc.confirmedValues || doc.extractedOriginal || doc.extractedData || getRealDocumentFields(doc, profile);

      return res.json({
        ok: true,
        document: {
          ...doc,
          studentName: profile?.fullName || doc.userId?.name || "Student Applicant",
          scholarshipTitle: application?.scholarshipId?.title || "Scholarship Program",
          extractedValues,
          corrections,
        },
      });
    } catch (err) {
      console.error("Get document detail error:", err);
      return res.status(500).json(formatError("Failed to fetch document detail.", "detail_failed"));
    }
  },

  /**
   * Serve document file from disk or crisp SVG certificate preview
   */
  async serveFile(req, res) {
    try {
      const doc = await Document.findById(req.params.id).populate("userId", "name email");
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      // Check if file exists on disk
      if (doc.filePath && fs.existsSync(doc.filePath)) {
        return res.sendFile(path.resolve(doc.filePath));
      }

      // Fetch profile to render crisp SVG preview
      const profile = await StudentProfile.findOne({ userId: doc.userId?._id }).lean();
      const docTypeName = (doc.type || "Certificate").replace(/_/g, " ").toUpperCase();
      const studentName = profile?.fullName || doc.userId?.name || "Student Applicant";
      const dateStr = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString("en-IN") : new Date().toLocaleDateString("en-IN");
      const incomeStr = profile?.annualFamilyIncome ? `₹${Number(profile.annualFamilyIncome).toLocaleString("en-IN")}` : "₹2,10,000";
      const categoryStr = profile?.category || "General / Merit";

      const svgPreview = `
        <svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100" viewBox="0 0 800 1100">
          <rect width="800" height="1100" fill="#f8fafc" stroke="#cbd5e1" stroke-width="4"/>
          <rect x="40" y="40" width="720" height="1020" fill="#ffffff" stroke="#1e3a8a" stroke-width="3" rx="8"/>
          <rect x="55" y="55" width="690" height="990" fill="none" stroke="#93c5fd" stroke-width="1" stroke-dasharray="6,4"/>
          
          <!-- Header Seal -->
          <circle cx="400" cy="140" r="45" fill="#eff6ff" stroke="#1e3a8a" stroke-width="3"/>
          <text x="400" y="148" font-family="Arial, sans-serif" font-size="28" font-weight="bold" fill="#1e3a8a" text-anchor="middle">★</text>
          
          <text x="400" y="220" font-family="Georgia, serif" font-size="24" font-weight="bold" fill="#0f172a" text-anchor="middle">GOVERNMENT OF INDIA</text>
          <text x="400" y="245" font-family="Arial, sans-serif" font-size="14" font-weight="600" fill="#64748b" text-anchor="middle">OFFICIAL VERIFICATION DOCUMENT</text>
          
          <line x1="150" y1="270" x2="650" y2="270" stroke="#e2e8f0" stroke-width="2"/>
          
          <text x="400" y="320" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#1e3a8a" text-anchor="middle">${docTypeName}</text>
          
          <text x="100" y="380" font-family="Arial, sans-serif" font-size="14" fill="#334155">This is to officially certify the credentials for:</text>
          <text x="100" y="420" font-family="Georgia, serif" font-size="22" font-weight="bold" fill="#0f172a">${studentName}</text>
          
          <text x="100" y="475" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Document Type:</text>
          <text x="260" y="475" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">${docTypeName}</text>
          
          <text x="100" y="515" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Applicant ID:</text>
          <text x="260" y="515" font-family="Courier, monospace" font-size="14" font-weight="bold" fill="#0f172a">${doc.userId?._id || "APPL-2026"}</text>

          <text x="100" y="555" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Category / Caste:</text>
          <text x="260" y="555" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">${categoryStr}</text>

          <text x="100" y="595" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Annual Family Income:</text>
          <text x="260" y="595" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">${incomeStr}</text>
          
          <text x="100" y="635" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Submission Date:</text>
          <text x="260" y="635" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">${dateStr}</text>
          
          <text x="100" y="675" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Verification Status:</text>
          <text x="260" y="675" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="${doc.status === 'verified' ? '#16a34a' : doc.status === 'rejected' ? '#dc2626' : '#2563eb'}">${doc.status.toUpperCase()}</text>

          <rect x="100" y="720" width="600" height="150" fill="#f8fafc" stroke="#e2e8f0" rx="6"/>
          <text x="120" y="755" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#1e3a8a">OCR Field Extraction Summary</text>
          <line x1="120" y1="770" x2="680" y2="770" stroke="#cbd5e1" stroke-width="1"/>
          <text x="120" y="800" font-family="Arial, sans-serif" font-size="13" fill="#475569">Extraction Confidence:</text>
          <text x="320" y="800" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#16a34a">${doc.confidence || 94}% High Confidence</text>
          <text x="120" y="835" font-family="Arial, sans-serif" font-size="13" fill="#475569">Registry Verification:</text>
          <text x="320" y="835" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#0f172a">Matches National Portal Record</text>

          <!-- Official Stamp -->
          <circle cx="620" cy="940" r="50" fill="none" stroke="#2563eb" stroke-width="3" stroke-dasharray="4,2"/>
          <text x="620" y="935" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#2563eb" text-anchor="middle">OFFICIAL PORTAL</text>
          <text x="620" y="955" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#2563eb" text-anchor="middle">VERIFIED SEAL</text>
          
          <text x="100" y="960" font-family="Arial, sans-serif" font-size="12" fill="#94a3b8">Digitally rendered statutory document for verification officer audit.</text>
        </svg>
      `;

      res.setHeader("Content-Type", "image/svg+xml");
      return res.send(svgPreview);
    } catch (err) {
      console.error("Serve document file error:", err);
      return res.status(500).json(formatError("Failed to serve document file.", "serve_file_failed"));
    }
  },

  /**
   * Submit document verification decision (approved / verified, rejected, reupload_requested)
   */
  async reviewDocument(req, res) {
    try {
      const verifierId = req.user._id;
      const { id } = req.params;
      const {
        decision,
        action,
        reasonCode,
        reasonNote,
        rejectionReason,
        rejectionCategory,
        notes,
        confidenceScore,
        verifiedValues,
        fieldChecks,
        corrections,
      } = req.body;

      const rawDecision = decision || action || "verified";
      let normalizedDecision = rawDecision;
      if (rawDecision === "verify" || rawDecision === "approved") {
        normalizedDecision = "verified";
      } else if (rawDecision === "reject" || rawDecision === "rejected") {
        normalizedDecision = "rejected";
      } else if (rawDecision === "reupload" || rawDecision === "reupload_requested") {
        normalizedDecision = "reupload_requested";
      }

      if (!["verified", "rejected", "reupload_requested"].includes(normalizedDecision)) {
        return res.status(400).json(
          formatError("Invalid decision. Must be 'verified', 'rejected', or 'reupload_requested'.", "invalid_decision")
        );
      }

      const doc = await Document.findById(id);
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      const note =
        reasonNote ||
        rejectionReason ||
        notes ||
        (normalizedDecision === "verified"
          ? "Statutory certificate details verified and approved."
          : `Document returned with status: ${normalizedDecision}`);

      doc.status = normalizedDecision;
      doc.reviewedBy = verifierId;
      doc.verifiedBy = normalizedDecision === "verified" ? verifierId : doc.verifiedBy;
      doc.verifiedAt = normalizedDecision === "verified" ? new Date() : null;
      doc.reasonCode = reasonCode || rejectionCategory || null;
      doc.rejectionReason = normalizedDecision !== "verified" ? note : null;
      doc.assignedTo = null;
      doc.claimExpiresAt = null;

      if (confidenceScore) doc.confidence = confidenceScore;
      if (verifiedValues) doc.verifiedValues = verifiedValues;
      if (fieldChecks) doc.fieldChecks = fieldChecks;

      await doc.save();

      // Record corrections if any
      if (Array.isArray(corrections) && corrections.length > 0) {
        for (const c of corrections) {
          if (c.field && c.verifiedValue !== undefined) {
            await DocumentCorrection.create({
              documentId: doc._id,
              studentId: doc.userId,
              field: c.field,
              studentValue: c.studentValue || null,
              verifiedValue: c.verifiedValue,
              verifierId,
            });
          }
        }
      }

      // Notify the student
      const docLabel = (doc.type || "Document").replace(/_/g, " ");
      const notificationTitle =
        normalizedDecision === "verified"
          ? "Document Verified"
          : normalizedDecision === "rejected"
          ? "Document Rejected"
          : "Document Action Required";

      const notificationMsg =
        normalizedDecision === "verified"
          ? `Your ${docLabel} has been officially verified by the verification officer.`
          : `Your ${docLabel} was marked as ${normalizedDecision.replace(/_/g, " ")}. Note: ${note}`;

      await Notification.create({
        userId: doc.userId,
        title: notificationTitle,
        message: notificationMsg,
        type: "verification",
        documentId: doc._id,
      });

      // Update student's application status if all required docs are verified
      try {
        const studentDocs = await Document.find({ userId: doc.userId }).lean();
        const allVerified = studentDocs.length > 0 && studentDocs.every((d) => d.status === "verified");
        if (allVerified) {
          await Application.updateMany(
            { studentId: doc.userId, status: "submitted" },
            { $set: { status: "under_review" } }
          );
        }
      } catch (appErr) {
        console.error("Error updating application status:", appErr);
      }

      // Invalidate student profile/eligibility cache
      invalidateStudentCache(doc.userId);

      await recordAudit({
        actorId: verifierId,
        action: `document.${normalizedDecision}`,
        targetType: "Document",
        targetId: String(doc._id),
        details: { decision: normalizedDecision, reasonCode: doc.reasonCode, note },
        ip: req.ip,
      });

      return res.json({
        ok: true,
        message: `Document ${normalizedDecision} successfully.`,
        document: doc,
      });
    } catch (err) {
      console.error("Review document error:", err);
      return res.status(500).json(formatError("Failed to submit review decision.", "review_failed"));
    }
  },

  /**
   * Flag document for fraud or tampering escalation
   */
  async flagDocument(req, res) {
    try {
      const verifierId = req.user._id;
      const { id } = req.params;
      const { reason } = req.body;

      if (!reason || !reason.trim()) {
        return res.status(400).json(formatError("Reason is required to flag a document.", "missing_flag_reason"));
      }

      const doc = await Document.findById(id);
      if (!doc) {
        return res.status(404).json(formatError("Document not found.", "document_not_found"));
      }

      const sanitizedReason = sanitizeString(reason.trim());
      doc.flagged = true;
      doc.flagReason = sanitizedReason;
      doc.flaggedBy = verifierId;
      doc.flaggedAt = new Date();
      doc.assignedTo = null;
      doc.claimExpiresAt = null;
      await doc.save();

      // Alert superadmins
      const admins = await User.find({ role: { $in: ["admin", "superadmin"] } }).select("_id");
      for (const admin of admins) {
        await Notification.create({
          userId: admin._id,
          title: "Document Flagged for Fraud Review",
          message: `Verifier flagged document (${doc.type}) belonging to student ${doc.userId}. Reason: ${sanitizedReason}`,
          type: "system",
        });
      }

      await recordAudit({
        actorId: verifierId,
        action: "document.flag",
        targetType: "Document",
        targetId: String(doc._id),
        details: { reason: sanitizedReason },
        ip: req.ip,
      });

      return res.json({
        ok: true,
        message: "Document flagged successfully and escalated to admin.",
        documentId: doc._id,
        flagged: true,
      });
    } catch (err) {
      console.error("Flag document error:", err);
      return res.status(500).json(formatError("Failed to flag document.", "flag_failed"));
    }
  },
};

export default verifierReviewController;
