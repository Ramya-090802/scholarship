/**
 * Scheduled Cron Jobs (Section 6.3)
 *
 * Implements:
 * 1. Deadline Reminders: daily at 09:00 Asia/Kolkata for 7, 3, 1 day thresholds
 * 2. Saved-Scholarship Status Sync: marks expired scholarships closed and alerts draft applicants
 * 3. Token Cleanup: purges expired OTPs and password reset tokens daily at midnight
 *
 * All jobs export manual runner functions for synchronous testing without waiting.
 */

import Scholarship from "../models/Scholarship.js";
import Application from "../models/Application.js";
import SavedScholarship from "../models/SavedScholarship.js";
import AccessRequest from "../models/AccessRequest.js";
import { notify } from "../services/notify.js";
import { cleanupExpiredMailRecords } from "../src/utils/mail.js";
import { getDaysLeft } from "../utils/timezone.js";

/**
 * 1. Deadline Reminders Job (Section 6.3)
 * Checks published scholarships with deadlines at 7, 3, or 1 days left.
 * Dispatches deduplicated notifications to students who saved or drafted.
 */
export async function runDeadlineRemindersJob(nowDate = new Date()) {
  const publishedScholarships = await Scholarship.find({
    status: "published",
    deadline: { $exists: true, $ne: null },
  });

  let remindersSent = 0;
  const targetThresholds = [7, 3, 1];

  for (const scholarship of publishedScholarships) {
    const daysLeft = getDaysLeft(scholarship.deadline, "Asia/Kolkata");
    if (daysLeft === null || !targetThresholds.includes(daysLeft)) {
      continue;
    }

    // Find students who saved this scholarship
    const savedRecords = await SavedScholarship.find({ scholarshipId: scholarship._id }).select("userId");
    // Find students who have an unsubmitted draft application
    const draftApps = await Application.find({ scholarshipId: scholarship._id, status: "draft" }).select("studentId");

    const studentIdSet = new Set();
    savedRecords.forEach((r) => studentIdSet.add(String(r.userId)));
    draftApps.forEach((a) => studentIdSet.add(String(a.studentId)));

    for (const studentId of studentIdSet) {
      const dedupeKey = `deadline_reminder_${studentId}_${scholarship._id}_${daysLeft}d`;
      try {
        const result = await notify({
          userId: studentId,
          key: "deadline_reminders",
          category: "deadline_reminders",
          type: "deadline",
          title: `Deadline Reminder: ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
          message: `The deadline for "${scholarship.title}" is in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}. Complete and submit your application soon.`,
          scholarshipId: scholarship._id,
          link: `/scholarships/${scholarship._id}`,
          dedupeKey,
        });

        if (result && !result.deduplicated) {
          remindersSent++;
        }
      } catch (err) {
        console.warn(`[Cron] Deadline reminder failed for user ${studentId}:`, err.message);
      }
    }
  }

  return {
    scholarshipsChecked: publishedScholarships.length,
    remindersSent,
  };
}

/**
 * 2. Saved-Scholarship Status Sync Job (Section 6.3)
 * Marks expired scholarships as 'closed' and alerts applicants with open drafts.
 */
export async function runScholarshipStatusSyncJob(nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);

  // Find published scholarships whose deadline has passed
  const expiredScholarships = await Scholarship.find({
    status: "published",
    deadline: { $lt: now },
  });

  let closedCount = 0;
  let notifiedDraftsCount = 0;

  for (const scholarship of expiredScholarships) {
    scholarship.status = "closed";
    scholarship.closedAt = now;
    await scholarship.save();
    closedCount++;

    // Find students who had unsubmitted drafts
    const draftApps = await Application.find({
      scholarshipId: scholarship._id,
      status: "draft",
    });

    for (const draft of draftApps) {
      const dedupeKey = `scholarship_closed_${draft.studentId}_${scholarship._id}`;
      try {
        const res = await notify({
          userId: draft.studentId,
          key: "deadline_reminders",
          category: "deadline_reminders",
          type: "deadline",
          title: "Scholarship Closed",
          message: `The application deadline for "${scholarship.title}" has passed and the scholarship is now closed.`,
          scholarshipId: scholarship._id,
          applicationId: draft._id,
          link: `/scholarships/${scholarship._id}`,
          dedupeKey,
        });

        if (res && !res.deduplicated) {
          notifiedDraftsCount++;
        }
      } catch (err) {
        console.warn(`[Cron] Scholarship closed notification failed for user ${draft.studentId}:`, err.message);
      }
    }
  }

  return {
    closedScholarshipsCount: closedCount,
    notifiedDraftsCount,
  };
}

/**
 * 3. Token Cleanup Job (Section 6.3)
 * Purges expired or already-used OTP codes and password reset tokens.
 */
export async function runCleanupExpiredTokensJob(nowDate = new Date()) {
  return cleanupExpiredMailRecords(nowDate);
}

/**
 * 4. Pending Access Requests Cleanup Job
 * Purges passwordHash from pending requests older than 30 days and sets status to 'expired'.
 */
export async function runCleanupPendingAccessRequestsJob(nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const res = await AccessRequest.updateMany(
    { status: "pending", createdAt: { $lt: thirtyDaysAgo } },
    { $set: { status: "expired" }, $unset: { passwordHash: 1 } }
  );

  return {
    expiredAccessRequests: res.modifiedCount || 0,
  };
}

export default {
  runDeadlineRemindersJob,
  runScholarshipStatusSyncJob,
  runCleanupExpiredTokensJob,
  runCleanupPendingAccessRequestsJob,
};
