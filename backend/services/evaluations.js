/**
 * Student Evaluations & Rule-Change Awareness Service (Section 4.3)
 *
 * Evaluates scholarships against student profile changes deterministically.
 * Dispatches one-time notifications when a student becomes eligible for a scholarship.
 * Respects student notification preferences and enforces deduplication keys.
 */

import StudentProfile from "../models/StudentProfile.js";
import Scholarship from "../models/Scholarship.js";
import StudentEvaluation from "../models/StudentEvaluation.js";
import { evaluate } from "./ruleEngine.js";
import { notify } from "./notify.js";

/**
 * Evaluates all published scholarships for a student, tracks status transitions,
 * and notifies when newly eligible.
 */
export async function syncStudentEvaluations(userId) {
  if (!userId) return;

  try {
    const [profile, scholarships] = await Promise.all([
      StudentProfile.findOne({ userId }),
      Scholarship.find({
        $or: [{ status: "published" }, { isActive: true }],
      }),
    ]);

    for (const scholarship of scholarships) {
      const evalRes = evaluate(scholarship, profile);
      const ruleVersion = scholarship.ruleVersion || "1.0.0";

      const previousEval = await StudentEvaluation.findOne({
        userId,
        scholarshipId: scholarship._id,
      });

      // Status change detection: notify once if newly eligible
      const wasEligible = previousEval && previousEval.status === "eligible";
      const isNowEligible = evalRes.status === "eligible";

      if (!wasEligible && isNowEligible) {
        await notify({
          userId,
          category: "new_matches",
          type: "in_app",
          title: "New Scholarship Match",
          message: `You are now eligible for ${scholarship.title}`,
          dedupeKey: `eligible_${userId}_${scholarship._id}_${ruleVersion}`,
          metadata: {
            scholarshipId: scholarship._id,
            ruleVersion,
            deadline: scholarship.deadline,
          },
        }).catch((err) => {
          console.warn("[Evaluations] Notification dispatch failed:", err.message);
        });
      }

      await StudentEvaluation.findOneAndUpdate(
        { userId, scholarshipId: scholarship._id },
        {
          $set: {
            ruleVersion,
            status: evalRes.status,
            evaluatedAt: new Date(),
          },
        },
        { upsert: true, returnDocument: "after" }
      );
    }
  } catch (err) {
    console.error("[Evaluations] Sync error for user:", userId, err);
  }
}

/**
 * Non-blocking background evaluation trigger for use in routes
 */
export function triggerBackgroundEvaluation(userId) {
  setImmediate(() => {
    syncStudentEvaluations(userId).catch((err) => {
      console.error("[Evaluations] Background execution failed:", err);
    });
  });
}

export default {
  syncStudentEvaluations,
  triggerBackgroundEvaluation,
};
