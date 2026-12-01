/**
 * Student Applications Service (Section 5)
 *
 * Implements complete application lifecycle:
 * - Draft management & autosave (Section 5.1 & 5.2)
 * - Custom questions validation (Section 5.3)
 * - Readiness checks: blockers & warnings (Section 5.4)
 * - One-transaction atomic submission with frozen snapshots (Section 5.5)
 * - Application withdrawal (Section 5.6)
 * - Tracking, timeline & next-step calculation (Section 5.7)
 */

import mongoose from "mongoose";
import Application from "../models/Application.js";
import ApplicationHistory from "../models/ApplicationHistory.js";
import ApplicationEvaluation from "../models/ApplicationEvaluation.js";
import Scholarship from "../models/Scholarship.js";
import StudentProfile from "../models/StudentProfile.js";
import Document from "../models/Document.js";
import User from "../models/User.js";
import { evaluate as evaluateRules } from "./ruleEngine.js";
import { recordAudit } from "./audit.js";
import { notify } from "./notify.js";
import { calculateCompletion } from "./profile.js";
import { getDaysSince, getTimezone } from "../utils/timezone.js";
import { DOC_TYPES } from "../config/documentTypes.js";
import { parsePagination, paginateResponse } from "../utils/pagination.js";

/**
 * Validates student answers against scholarship custom questions (Section 5.3)
 */
export function validateApplicationAnswers(questions = [], answers = {}) {
  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    return { valid: true };
  }

  const ansObj = answers || {};

  for (const q of questions) {
    const val = ansObj[q.id];
    const isMissing = val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0);

    if (q.required && isMissing) {
      return {
        valid: false,
        questionId: q.id,
        error: `Answer required for question: "${q.prompt}"`,
      };
    }

    if (!isMissing) {
      if (q.type === "short_text" && String(val).length > 250) {
        return {
          valid: false,
          questionId: q.id,
          error: `Answer for "${q.prompt}" exceeds maximum length of 250 characters.`,
        };
      }

      if (q.type === "long_text" && String(val).length > 2000) {
        return {
          valid: false,
          questionId: q.id,
          error: `Answer for "${q.prompt}" exceeds maximum length of 2000 characters.`,
        };
      }

      if (q.type === "choice") {
        const allowed = q.options || [];
        if (allowed.length > 0 && !allowed.includes(String(val))) {
          return {
            valid: false,
            questionId: q.id,
            error: `Invalid choice for "${q.prompt}". Allowed options: ${allowed.join(", ")}`,
          };
        }
      }

      if (q.type === "yes_no") {
        const norm = String(val).trim().toLowerCase();
        if (!["yes", "no", "true", "false"].includes(norm)) {
          return {
            valid: false,
            questionId: q.id,
            error: `Answer for "${q.prompt}" must be Yes or No.`,
          };
        }
      }
    }
  }

  return { valid: true };
}

/**
 * Pre-submission readiness check (Section 5.4)
 * Returns { ready: boolean, blockers: [], warnings: [] }
 */
export async function checkApplicationReadiness(applicationId, userId) {
  const application = await Application.findById(applicationId);
  if (!application) {
    throw new Error("Application not found.");
  }

  if (application.studentId.toString() !== userId.toString()) {
    throw new Error("Access denied. You do not own this application.");
  }

  const [scholarship, user, profile, userDocs] = await Promise.all([
    Scholarship.findById(application.scholarshipId),
    User.findById(userId),
    StudentProfile.findOne({ userId }),
    Document.find({ userId }),
  ]);

  if (!scholarship) {
    throw new Error("Associated scholarship not found.");
  }

  const blockers = [];
  const warnings = [];

  // 1. Blocker: Email verification
  if (!user || !user.emailVerified) {
    blockers.push({
      code: "email_not_verified",
      message: "Email verification is required before submitting applications.",
    });
  }

  // 2. Blocker: Profile missing required fields
  const profileCompletion = calculateCompletion(profile, userDocs);
  const missingFieldItems = (profileCompletion.missing || []).filter((m) => m.type === "field");
  if (missingFieldItems.length > 0) {
    blockers.push({
      code: "profile_incomplete",
      message: "Your profile is missing required fields.",
      missing: missingFieldItems,
    });
  }

  // 3. Blocker & Warnings: Required documents
  const reqDocs = scholarship.requiredDocuments || ["marksheet", "income_certificate", "id_proof"];
  // Group latest version of each document type
  const latestDocsByType = new Map();
  for (const doc of userDocs) {
    const existing = latestDocsByType.get(doc.type);
    if (!existing || (doc.version || 1) > (existing.version || 1)) {
      latestDocsByType.set(doc.type, doc);
    }
  }

  for (const dt of reqDocs) {
    const doc = latestDocsByType.get(dt);
    const meta = DOC_TYPES[dt];
    const docLabel = meta?.label || dt;

    if (!doc) {
      blockers.push({
        code: "document_missing",
        documentType: dt,
        message: `Required document "${docLabel}" has not been uploaded.`,
      });
    } else if (doc.status === "rejected" || doc.status === "needs_reupload") {
      blockers.push({
        code: "document_rejected",
        documentType: dt,
        message: `Document "${docLabel}" was rejected or requires re-upload.`,
        reason: doc.reviewerFeedback || doc.rejectionReason || null,
      });
    } else if (doc.status !== "verified") {
      // Warning: uploaded but not yet approved by official verifier
      warnings.push({
        code: "document_unverified",
        documentType: dt,
        message: `Document "${docLabel}" is uploaded but pending review by an official verifier.`,
      });
    }
  }

  // 4. Blocker: Custom scholarship questions unanswered
  const questions = scholarship.applicationQuestions || [];
  const qValidation = validateApplicationAnswers(questions, application.answers || {});
  if (!qValidation.valid) {
    blockers.push({
      code: "questions_incomplete",
      questionId: qValidation.questionId,
      message: qValidation.error,
    });
  }

  // 5. Blocker: Scholarship deadline passed
  if (scholarship.deadline) {
    const now = new Date();
    if (new Date(scholarship.deadline) < now) {
      blockers.push({
        code: "deadline_passed",
        message: "The scholarship application deadline has passed.",
      });
    }
  }

  // 6. Blocker: Scholarship inactive or closed
  if (scholarship.status !== "published" || scholarship.isActive === false) {
    blockers.push({
      code: "scholarship_closed",
      message: "This scholarship is no longer active or accepting applications.",
    });
  }

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
    scholarship,
    user,
    profile,
    documents: Array.from(latestDocsByType.values()),
  };
}

/**
 * Calculates human-friendly next step message (Section 5.7)
 */
export function determineNextStep(status, documents = []) {
  switch (status) {
    case "draft":
      return "Complete required profile fields and submit before deadline";
    case "submitted": {
      const hasUnverified = (documents || []).some((d) => d.verified !== true && d.status !== "verified");
      return hasUnverified
        ? "Awaiting document verification by verifier"
        : "Awaiting initial review by scholarship committee";
    }
    case "under_review":
      return "Review in progress by provider";
    case "needs_action":
      return "Action required - check feedback on documents or details";
    case "approved":
      return "Application approved - awaiting final award allocation";
    case "awarded":
      return "Awarded - check disbursement details";
    case "rejected":
      return "Application closed";
    case "withdrawn":
      return "Application withdrawn";
    default:
      return "Check application status";
  }
}

/**
 * One-transaction atomic application submission (Section 5.5)
 */
export async function submitApplication(applicationId, userId, ip = null) {
  const application = await Application.findById(applicationId);
  if (!application) {
    return { success: false, status: 404, error: { message: "Application not found.", code: "not_found" } };
  }

  if (application.studentId.toString() !== userId.toString()) {
    return { success: false, status: 403, error: { message: "Access denied.", code: "forbidden" } };
  }

  if (application.status !== "draft") {
    return {
      success: false,
      status: 400,
      error: { message: "Only draft applications can be submitted.", code: "application_not_draft" },
    };
  }

  // a. Check readiness
  const readiness = await checkApplicationReadiness(applicationId, userId);
  if (!readiness.ready) {
    return {
      success: false,
      status: 400,
      error: {
        message: "Application is not ready for submission.",
        code: "not_ready",
        blockers: readiness.blockers,
        warnings: readiness.warnings,
      },
    };
  }

  const { scholarship, profile, documents } = readiness;

  // b. Run rule engine one final time
  const evalResult = evaluateRules(scholarship, profile);
  if (evalResult.status !== "eligible") {
    return {
      success: false,
      status: 400,
      error: {
        message: "You do not meet all published eligibility criteria.",
        code: "not_eligible",
        details: evalResult,
      },
    };
  }

  // c. Freeze snapshots:
  // - profile_snapshot
  const profileSnapshot = profile ? JSON.parse(JSON.stringify(profile.toObject ? profile.toObject() : profile)) : {};

  // - application_documents
  const applicationDocuments = (documents || []).map((d) => ({
    documentId: d._id,
    version: d.version || 1,
    type: d.type,
    originalName: d.originalName,
    status: d.status,
    verified: d.status === "verified",
  }));

  // Perform atomic persistence (with session/transaction support if replica set active)
  let session = null;
  let useTransaction = false;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    useTransaction = true;
  } catch {
    // Standalone Mongo does not support transactions; proceed gracefully without session
    session = null;
    useTransaction = false;
  }

  try {
    const sessionOpt = useTransaction && session ? { session } : {};

    // d. Update Application
    application.status = "submitted";
    application.submittedAt = new Date();
    application.profileSnapshot = profileSnapshot;
    application.documents = applicationDocuments;
    application.eligibilityResult = {
      eligible: true,
      rulesChecked: evalResult.rulesChecked,
    };
    application.version = (application.version || 1) + 1;
    await application.save(sessionOpt);

    // Save rule engine decision snapshot in ApplicationEvaluation
    await ApplicationEvaluation.create(
      [
        {
          applicationId: application._id,
          ruleVersion: scholarship.ruleVersion || 1,
          status: "eligible",
          conditions: evalResult.rulesChecked,
          evaluatedAt: new Date(),
        },
      ],
      sessionOpt
    );

    // e. Write ApplicationHistory row
    await ApplicationHistory.create(
      [
        {
          applicationId: application._id,
          fromStatus: "draft",
          toStatus: "submitted",
          actorId: userId,
          actorRole: "student",
          note: "Application submitted by student",
          createdAt: new Date(),
        },
      ],
      sessionOpt
    );

    if (useTransaction && session) {
      await session.commitTransaction();
      session.endSession();
    }
  } catch (err) {
    if (useTransaction && session) {
      await session.abortTransaction();
      session.endSession();
    }
    throw err;
  }

  // f. Record audit log
  await recordAudit({
    actorId: userId,
    action: "application.submitted",
    targetType: "Application",
    targetId: application._id.toString(),
    details: {
      scholarshipId: scholarship._id,
      ruleVersion: scholarship.ruleVersion || 1,
    },
    ip,
  }).catch((err) => console.warn("Audit log error:", err.message));

  // g. Notify student
  await notify({
    userId,
    key: "application_updates",
    category: "application_updates",
    type: "application",
    title: "Application Submitted",
    message: `Your application for "${scholarship.title}" has been successfully submitted.`,
    scholarshipId: scholarship._id,
    applicationId: application._id,
  }).catch((err) => console.warn("Notification error:", err.message));

  return { success: true, application };
}

/**
 * Withdraw application (Section 5.6)
 * Allowed only while status is 'submitted'
 */
export async function withdrawApplication(applicationId, userId, reason = null, ip = null) {
  const application = await Application.findById(applicationId).populate("scholarshipId", "title");
  if (!application) {
    return { success: false, status: 404, error: { message: "Application not found.", code: "not_found" } };
  }

  if (application.studentId.toString() !== userId.toString()) {
    return { success: false, status: 403, error: { message: "Access denied.", code: "forbidden" } };
  }

  if (application.status === "draft") {
    return {
      success: false,
      status: 400,
      error: {
        message: "Draft applications cannot be withdrawn. You may simply delete or abandon them.",
        code: "cannot_withdraw_draft",
      },
    };
  }

  if (application.status === "under_review") {
    return {
      success: false,
      status: 400,
      error: {
        message: "Application is under review. Please contact support to request withdrawal.",
        code: "cannot_withdraw_under_review",
      },
    };
  }

  if (application.status !== "submitted") {
    return {
      success: false,
      status: 400,
      error: {
        message: `Cannot withdraw application in status '${application.status}'.`,
        code: "invalid_status_for_withdrawal",
      },
    };
  }

  // Perform withdrawal
  const fromStatus = application.status;
  application.status = "withdrawn";
  application.withdrawalReason = reason ? String(reason).trim() : null;
  application.version = (application.version || 1) + 1;
  await application.save();

  // Write history entry
  await ApplicationHistory.create({
    applicationId: application._id,
    fromStatus,
    toStatus: "withdrawn",
    actorId: userId,
    actorRole: "student",
    note: reason ? String(reason).trim() : "Withdrawn by student",
    createdAt: new Date(),
  });

  // Record audit
  await recordAudit({
    actorId: userId,
    action: "application.withdrawn",
    targetType: "Application",
    targetId: application._id.toString(),
    details: { reason },
    ip,
  }).catch((err) => console.warn("Audit log error:", err.message));

  // Notify student
  await notify({
    userId,
    key: "application_updates",
    category: "application_updates",
    type: "application",
    title: "Application Withdrawn",
    message: `You have withdrawn your application for "${application.scholarshipId?.title || "the scholarship"}".`,
    scholarshipId: application.scholarshipId?._id,
    applicationId: application._id,
  }).catch((err) => console.warn("Notification error:", err.message));

  return { success: true, application };
}

export default {
  validateApplicationAnswers,
  checkApplicationReadiness,
  determineNextStep,
  submitApplication,
  withdrawApplication,
};
