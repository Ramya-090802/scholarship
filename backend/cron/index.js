/**
 * Cron Job Orchestrator & Cluster Guard (Section 6.3)
 */

import cron from "node-cron";
import cluster from "node:cluster";
import {
  runDeadlineRemindersJob,
  runScholarshipStatusSyncJob,
  runCleanupExpiredTokensJob,
  runCleanupPendingAccessRequestsJob,
} from "./jobs.js";

let scheduledTasks = [];

/**
 * Initializes all background cron tasks.
 * Guards against duplicate execution across clustered workers.
 */
export function startCronJobs() {
  // Only run in the primary cluster process
  if (cluster.isPrimary === false) {
    return;
  }

  // Stop any previously running tasks if re-initializing
  stopCronJobs();

  // 1. Deadline reminders daily at 09:00 Asia/Kolkata (0 9 * * *)
  const deadlineTask = cron.schedule(
    "0 9 * * *",
    () => {
      runDeadlineRemindersJob().catch((err) => {
        console.error("[Cron Error] Deadline reminders failed:", err.message);
      });
    },
    { timezone: "Asia/Kolkata" }
  );
  scheduledTasks.push(deadlineTask);

  // 2. Status sync: checks expired scholarships every 15 minutes (*/15 * * * *)
  const syncTask = cron.schedule(
    "*/15 * * * *",
    () => {
      runScholarshipStatusSyncJob().catch((err) => {
        console.error("[Cron Error] Scholarship status sync failed:", err.message);
      });
    },
    { timezone: "Asia/Kolkata" }
  );
  scheduledTasks.push(syncTask);

  // 3. Purge expired tokens and old pending access requests daily at midnight Asia/Kolkata (0 0 * * *)
  const cleanupTask = cron.schedule(
    "0 0 * * *",
    () => {
      runCleanupExpiredTokensJob().catch((err) => {
        console.error("[Cron Error] Token cleanup failed:", err.message);
      });
      runCleanupPendingAccessRequestsJob().catch((err) => {
        console.error("[Cron Error] Access requests cleanup failed:", err.message);
      });
    },
    { timezone: "Asia/Kolkata" }
  );
  scheduledTasks.push(cleanupTask);

  console.log("✓ Initialized background cron jobs (Asia/Kolkata timezone).");
}

export function stopCronJobs() {
  for (const task of scheduledTasks) {
    try {
      task.stop();
    } catch {
      // ignore
    }
  }
  scheduledTasks = [];
}

export {
  runDeadlineRemindersJob,
  runScholarshipStatusSyncJob,
  runCleanupExpiredTokensJob,
  runCleanupPendingAccessRequestsJob,
};

export default {
  startCronJobs,
  stopCronJobs,
  runDeadlineRemindersJob,
  runScholarshipStatusSyncJob,
  runCleanupExpiredTokensJob,
  runCleanupPendingAccessRequestsJob,
};
