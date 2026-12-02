import express from "express";
import mongoose from "mongoose";
import StudentProfile from "../models/StudentProfile.js";
import Scholarship from "../models/Scholarship.js";
import RecommendationEvent, { logRecommendationEvents } from "../models/RecommendationEvent.js";
import { requireAuth } from "../middleware/auth.js";
import { checkRecommendationEligibility, PUBLISHED_SCHOLARSHIP_FILTER } from "../services/eligibility.js";

const router = express.Router();

router.use(requireAuth);

function normalizeRankLabel(rawLabel, score) {
  if (typeof rawLabel === "string" && rawLabel.trim()) {
    const lower = rawLabel.trim().toLowerCase();
    if (lower.includes("strong")) return "strong";
    if (lower.includes("good")) return "good";
    if (lower.includes("fair") || lower.includes("eligible")) return "fair";
  }
  if (typeof score === "number" && Number.isFinite(score)) {
    if (score >= 80) return "strong";
    if (score >= 60) return "good";
    return "fair";
  }
  return "fair";
}

function sortFallbackByDeadline(eligibleItems) {
  return [...eligibleItems]
    .sort((a, b) => {
      const da = a.scholarship?.deadline ? new Date(a.scholarship.deadline).getTime() : Infinity;
      const db = b.scholarship?.deadline ? new Date(b.scholarship.deadline).getTime() : Infinity;
      const validA = Number.isFinite(da) ? da : Infinity;
      const validB = Number.isFinite(db) ? db : Infinity;
      return validA - validB;
    })
    .map((item) => ({
      ...item,
      matchScore: null,
      rankLabel: "fair",
      rankReasons: item.scholarship?.deadline
        ? ["Sorted by nearest deadline (AI ranking unavailable)"]
        : ["Meets published eligibility rules"],
    }));
}

/**
 * Ranks eligible scholarships via AI engine with 4000ms timeout and optional X-Internal-Key,
 * falling back to deadline order if the AI service is unconfigured, times out, or errors.
 */
export async function rankEligibleScholarships(
  student,
  eligibleItems,
  {
    fetchImpl = fetch,
    aiServiceUrl = process.env.AI_SERVICE_URL,
    aiServiceKey = process.env.AI_SERVICE_KEY,
  } = {}
) {
  if (!eligibleItems || eligibleItems.length === 0) {
    return { ranked: [], fallbackUsed: false };
  }

  const baseUrl = aiServiceUrl ? String(aiServiceUrl).trim().replace(/\/+$/, "") : "";
  if (!baseUrl) {
    return { ranked: sortFallbackByDeadline(eligibleItems), fallbackUsed: true };
  }

  try {
    const headers = { "Content-Type": "application/json" };
    if (aiServiceKey && String(aiServiceKey).trim()) {
      headers["X-Internal-Key"] = String(aiServiceKey).trim();
    }

    const aiResponse = await fetchImpl(`${baseUrl}/recommend`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        student: {
          educationLevel: student.educationLevel || student.level || null,
          course: student.course || "",
          state: student.state || "",
          district: student.district || "",
          category: student.category ?? null,
          interests: Array.isArray(student.interests) ? student.interests : [],
          annualFamilyIncome: student.annualFamilyIncome ?? student.income ?? null,
          marksPercentage: student.marksPercentage ?? student.marks ?? null,
        },
        scholarships: eligibleItems.map((item) => ({
          id: item.scholarship._id.toString(),
          title: item.scholarship.title,
          description: item.scholarship.description,
          provider: item.scholarship.provider,
          educationLevels: item.scholarship.educationLevels,
          eligibleCourses: item.scholarship.eligibleCourses,
          eligibleStates: item.scholarship.eligibleStates,
          eligibleCategories: item.scholarship.eligibleCategories,
          minMarksPercentage: item.scholarship.minMarksPercentage ?? null,
          maxFamilyIncome: item.scholarship.maxFamilyIncome ?? null,
          amount: item.scholarship.amount ?? null,
          amountPeriod: item.scholarship.amountPeriod ?? null,
          deadline: item.scholarship.deadline,
        })),
      }),
    });

    if (!aiResponse.ok) {
      throw new Error(`AI recommendation service returned status ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const recList = Array.isArray(aiData?.recommendations) ? aiData.recommendations : null;
    if (!recList) {
      throw new Error("Invalid AI recommendation response payload");
    }

    const recMap = new Map(recList.map((r) => [String(r.id), r]));
    const ranked = eligibleItems
      .map((item) => {
        const rec = recMap.get(item.scholarship._id.toString());
        const score = rec?.semanticScore ?? null;
        return {
          ...item,
          matchScore: score,
          rankLabel: normalizeRankLabel(rec?.rankLabel, score),
          rankReasons: Array.isArray(rec?.rankReasons) ? rec.rankReasons : [],
        };
      })
      .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));

    return { ranked, fallbackUsed: false };
  } catch (err) {
    console.warn("AI ranking unavailable, using deadline fallback:", err.message);
    return { ranked: sortFallbackByDeadline(eligibleItems), fallbackUsed: true };
  }
}

// GET: Generate scholarship recommendations
router.get("/", async (req, res) => {
  try {
    const student = await StudentProfile.findOne({
      userId: req.userId
    });

    if (!student) {
      return res.status(404).json({
        message: "Please create your student profile first"
      });
    }

    const scholarships = await Scholarship.find(PUBLISHED_SCHOLARSHIP_FILTER);

    const eligible = [];
    const needsInformation = [];
    const notEligible = [];

    for (const scholarship of scholarships) {
      const result = checkRecommendationEligibility(student, scholarship);

      const item = {
        scholarship,
        eligibility: result
      };

      if (result.status === "eligible") {
        eligible.push(item);
      } else if (result.status === "needs_information") {
        needsInformation.push(item);
      } else {
        notEligible.push(item);
      }
    }

    // Send only eligible scholarships to the AI ranking service (falls back to deadline order if unavailable)
    const { ranked, fallbackUsed } = await rankEligibleScholarships(student, eligible);

    const formatItem = item => ({
      id: item.scholarship._id,
      title: item.scholarship.title,
      provider: item.scholarship.provider,
      description: item.scholarship.description,
      deadline: item.scholarship.deadline,
      applicationUrl: item.scholarship.applicationUrl,
      sourceUrl: item.scholarship.sourceUrl,
      matchScore: item.matchScore ?? null,
      rankLabel: item.rankLabel || null,
      rankReasons: Array.isArray(item.rankReasons) ? item.rankReasons : [],
      eligibilityStatus: item.eligibility.status,
      reasons: item.eligibility.reasons,
      checks: item.eligibility.checks
    });

    const recommendations = ranked.map(formatItem);

    // Log 'shown' events non-blockingly for returned recommendations
    logRecommendationEvents(
      recommendations.map((rec, index) => ({
        userId: req.userId,
        scholarshipId: rec.id,
        event: "shown",
        source: "recommendations_api",
        rankScore: rec.matchScore,
        rankLabel: rec.rankLabel,
        fallbackUsed,
        metadata: { position: index },
      }))
    ).catch(() => {});

    res.json({
      message: "Scholarship recommendations generated",
      fallbackUsed,
      summary: {
        eligible: ranked.length,
        needsInformation: needsInformation.length,
        notEligible: notEligible.length
      },
      recommendations,
      needsInformation: needsInformation.map(formatItem),
      notEligible: notEligible.map(formatItem)
    });

  } catch (error) {
    console.error("Recommendation error:", error.message);

    res.status(500).json({
      message: "Unable to generate recommendations."
    });
  }
});

// POST: Explicitly log a recommendation event ('shown', 'saved', 'applied')
router.post("/events", async (req, res) => {
  try {
    const { scholarshipId, event, source, rankScore, rankLabel, metadata } = req.body || {};
    if (!scholarshipId || !mongoose.isValidObjectId(scholarshipId)) {
      return res.status(400).json({ message: "Valid scholarshipId is required." });
    }
    if (!["shown", "saved", "applied"].includes(event)) {
      return res.status(400).json({ message: "event must be shown, saved, or applied." });
    }

    await logRecommendationEvents({
      userId: req.userId,
      scholarshipId,
      event,
      source: source || "frontend",
      rankScore: typeof rankScore === "number" ? rankScore : null,
      rankLabel: rankLabel || null,
      metadata: metadata && typeof metadata === "object" ? metadata : {},
    });

    return res.status(201).json({ ok: true, event, scholarshipId });
  } catch (error) {
    console.error("Recommendation event error:", error.message);
    return res.status(500).json({ message: "Failed to log recommendation event." });
  }
});

export default router;