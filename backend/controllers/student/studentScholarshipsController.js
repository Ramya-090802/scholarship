import mongoose from "mongoose";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Application from "../../models/Application.js";
import SavedScholarship from "../../models/SavedScholarship.js";
import Document from "../../models/Document.js";
import { logRecommendationEvents } from "../../models/RecommendationEvent.js";
import { evaluate as evaluateRules, PUBLISHED_SCHOLARSHIP_FILTER } from "../../services/eligibility.js";
import { buildExplanation, normalizeLanguage } from "../../services/eligibilityExplanation.js";
import { getDaysLeft } from "../../utils/timezone.js";
import { DOC_TYPES } from "../../config/documentTypes.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

/**
 * Builds detailed rules array for frontend breakdown table using shared eligibility engine.
 */
function buildDetailedRules(scholarship, profile) {
  return evaluateRules(scholarship, profile).rulesChecked;
}

/**
 * Controller for Student Scholarships Page
 */
export const studentScholarshipsController = {
  /**
   * GET /api/student/scholarships
   * Explores and matches scholarships against student profile with statutory rules breakdown
   */
  async getScholarships(req, res) {
    res.set("Cache-Control", "private, no-store");
    const userId = String(req.userId || req.user?._id);

    const q = req.query.q ? req.query.q.trim().toLowerCase() : "";
    const tab = req.query.tab || "all"; // 'all' | 'recommended' | 'saved' | 'applied'
    const matchFilter = req.query.matchFilter || req.query.match || "all"; // 'all' | 'high' | 'medium' | 'low'
    const statusFilter = req.query.status || "all";

    try {
      const [profile, userApps, savedRecords, userDocs, allScholarships] = await Promise.all([
        StudentProfile.findOne({ userId }).lean(),
        Application.find({ $or: [{ studentId: userId }, { userId }] }).lean(),
        SavedScholarship.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
        Scholarship.find(PUBLISHED_SCHOLARSHIP_FILTER).sort({ deadline: 1 }).lean(),
      ]);

      const appByScholarship = new Map();
      userApps.forEach((a) => {
        appByScholarship.set(String(a.scholarshipId), {
          id: String(a._id),
          status: a.status,
          submittedAt: a.submittedAt || a.createdAt,
        });
      });

      const savedSet = new Set(savedRecords.map((s) => String(s.scholarshipId)));

      const evaluatedItems = allScholarships.map((s) => {
        const evalRes = evaluateRules(s, profile, userDocs);
        const detailedRules = evalRes.rulesChecked;
        const daysLeft = getDaysLeft(s.deadline);
        const app = appByScholarship.get(String(s._id)) || null;
        const isSaved = savedSet.has(String(s._id));

        return {
          _id: String(s._id),
          id: String(s._id),
          title: s.title,
          provider: s.provider,
          description: s.description,
          amount:
            s.amount != null
              ? `₹${Number(s.amount).toLocaleString("en-IN")}${s.amountPeriod && s.amountPeriod !== "one_time" ? `/${s.amountPeriod}` : ""}`
              : "-",
          rawAmount: s.amount ?? null,
          amountPeriod: s.amountPeriod || "year",
          awardAmount: s.awardAmount || null,
          deadline: s.deadline,
          daysLeft,
          matchScore: evalRes.matchScore,
          matchPct: evalRes.matchScore,
          status: evalRes.status,
          summary: evalRes.summary,
          conditionsMet: evalRes.conditionsMet,
          saved: isSaved,
          applied: app !== null,
          application: app,
          rules: detailedRules.length > 0 ? detailedRules : evalRes.rulesChecked,
          rulesChecked: detailedRules.length > 0 ? detailedRules : evalRes.rulesChecked,
          conditions: evalRes.conditions,
          missingItems: evalRes.missingItems,
          documentsStatus: evalRes.documentsStatus,
          requiredDocuments: Array.isArray(s.requiredDocuments) ? s.requiredDocuments : [],
          educationLevels: Array.isArray(s.educationLevels) ? s.educationLevels : [],
          eligibleCourses: Array.isArray(s.eligibleCourses) ? s.eligibleCourses : [],
          eligibleStates: Array.isArray(s.eligibleStates) ? s.eligibleStates : [],
          eligibleCategories: Array.isArray(s.eligibleCategories) ? s.eligibleCategories : [],
          minMarksPercentage: s.minMarksPercentage ?? null,
          maxFamilyIncome: s.maxFamilyIncome ?? null,
          totalSlots: s.totalSlots ?? null,
          applicationUrl: s.applicationUrl || null,
          sourceUrl: s.sourceUrl || null,
          createdAt: s.createdAt || null,
        };
      });

      // Tab counts
      const tabCounts = {
        all: evaluatedItems.length,
        recommended: evaluatedItems.filter((i) => i.status === "eligible" || i.status === "almost_eligible").length,
        matched: evaluatedItems.filter((i) => i.status === "eligible" || i.status === "almost_eligible").length,
        saved: evaluatedItems.filter((i) => i.saved).length,
        applied: evaluatedItems.filter((i) => i.applied).length,
      };

      // Filter by tab
      let filtered = evaluatedItems;
      if (tab === "saved") {
        filtered = filtered.filter((i) => i.saved);
      } else if (tab === "applied") {
        filtered = filtered.filter((i) => i.applied);
      } else if (tab === "recommended" || tab === "matched") {
        filtered = filtered.filter((i) => i.status === "eligible" || i.status === "almost_eligible");
      }

      // Filter by search text
      if (q) {
        filtered = filtered.filter(
          (s) =>
            s.title?.toLowerCase().includes(q) ||
            s.provider?.toLowerCase().includes(q) ||
            s.description?.toLowerCase().includes(q)
        );
      }

      // Filter by match level
      if (matchFilter === "high") {
        filtered = filtered.filter((s) => s.matchPct > 70);
      } else if (matchFilter === "medium") {
        filtered = filtered.filter((s) => s.matchPct >= 40 && s.matchPct <= 70);
      } else if (matchFilter === "low") {
        filtered = filtered.filter((s) => s.matchPct < 40);
      }

      // Filter by status
      if (statusFilter === "eligible") {
        filtered = filtered.filter((s) => s.status === "eligible");
      } else if (statusFilter === "saved") {
        filtered = filtered.filter((s) => s.saved);
      } else if (statusFilter === "applied") {
        filtered = filtered.filter((s) => s.applied);
      }

      return res.json({
        ok: true,
        scholarships: filtered,
        total: filtered.length,
        count: filtered.length,
        tabCounts,
      });
    } catch (err) {
      console.error("Get scholarships error:", err);
      return res.status(500).json({ ok: false, message: "Failed to load scholarships." });
    }
  },

  /**
   * GET /api/student/scholarships/:id/eligibility
   */
  async getScholarshipById(req, res) {
    try {
      const { id } = req.params;
      const userId = req.userId || req.user?._id;

      const [scholarship, profile, userDocs] = await Promise.all([
        Scholarship.findOne({ _id: id, ...PUBLISHED_SCHOLARSHIP_FILTER }).lean(),
        StudentProfile.findOne({ userId }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      const evalRes = evaluateRules(scholarship, profile, userDocs);
      const detailedRules = evalRes.rulesChecked;

      const reqDocs = Array.isArray(scholarship.requiredDocuments)
        ? scholarship.requiredDocuments.filter(Boolean)
        : [];
      const missingDocs = (evalRes.documentsStatus?.items || [])
        .filter((d) => d.result !== "pass")
        .map((d) => d.key);
      const language = normalizeLanguage(req.query?.lang || req.query?.language || profile?.preferredLanguage);
      const explanation = buildExplanation(evalRes, scholarship, language);

      return res.json({
        ok: true,
        scholarship: {
          ...scholarship,
          requiredDocuments: reqDocs,
          daysLeft: getDaysLeft(scholarship.deadline),
        },
        eligibilityStatus: evalRes.status,
        status: evalRes.status,
        eligible: evalRes.eligible,
        matchScore: evalRes.matchScore,
        conditionsMet: evalRes.conditionsMet,
        rulesChecked: detailedRules,
        rules: detailedRules,
        conditions: evalRes.conditions,
        missingItems: evalRes.missingItems,
        documentsStatus: evalRes.documentsStatus,
        missingDocuments: missingDocs,
        explanation,
      });
    } catch (err) {
      console.error("Get scholarship eligibility error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch scholarship eligibility." });
    }
  },

  /**
   * POST /api/student/saved-scholarships & /api/student/scholarships/:id/save
   */
  async saveScholarship(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const scholarshipId = req.params.id || req.body.scholarshipId;

      if (!scholarshipId) {
        return res.status(400).json({ ok: false, message: "scholarshipId is required." });
      }

      const scholarship = await Scholarship.findOne({ _id: scholarshipId, ...PUBLISHED_SCHOLARSHIP_FILTER });
      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      const existing = await SavedScholarship.findOne({
        $or: [
          { userId, scholarshipId },
          { studentId: userId, scholarshipId },
        ],
      });

      if (existing) {
        return res.json({ ok: true, saved: true, message: "Scholarship already saved." });
      }

      await SavedScholarship.create({
        userId,
        studentId: userId,
        scholarshipId,
      });

      logRecommendationEvents({
        userId,
        scholarshipId,
        event: "saved",
        source: "student_scholarships",
      }).catch(() => {});

      invalidateStudentCache(userId);
      return res.status(201).json({ ok: true, saved: true, message: "Scholarship saved successfully." });
    } catch (err) {
      console.error("Save scholarship error:", err);
      return res.status(500).json({ ok: false, message: "Failed to save scholarship." });
    }
  },

  /**
   * DELETE /api/student/saved-scholarships/:scholarshipId & /api/student/scholarships/:id/save
   */
  async unsaveScholarship(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const scholarshipId = req.params.scholarshipId || req.params.id;

      if (!scholarshipId) {
        return res.status(400).json({ ok: false, message: "scholarshipId is required." });
      }

      await SavedScholarship.deleteMany({
        $or: [
          { userId, scholarshipId },
          { studentId: userId, scholarshipId },
        ],
      });

      invalidateStudentCache(userId);
      return res.json({ ok: true, saved: false, message: "Scholarship unsaved successfully." });
    } catch (err) {
      console.error("Unsave scholarship error:", err);
      return res.status(500).json({ ok: false, message: "Failed to unsave scholarship." });
    }
  },

  /**
   * GET /api/student/saved-scholarships
   */
  async getSavedScholarships(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const saved = await SavedScholarship.find({
        $or: [{ userId }, { studentId: userId }],
      })
        .populate("scholarshipId")
        .sort({ createdAt: -1 })
        .lean();

      const scholarships = saved
        .filter((s) => s.scholarshipId && s.scholarshipId.status === "published" && s.scholarshipId.isActive !== false)
        .map((s) => ({
          ...s.scholarshipId,
          saved: true,
        }));

      return res.json({ ok: true, scholarships, count: scholarships.length });
    } catch (err) {
      console.error("Get saved scholarships error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch saved scholarships." });
    }
  },

  /**
   * GET /api/student/scholarships/compare
   */
  async compareScholarships(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const rawIds = req.query.ids ? String(req.query.ids).split(",") : [];
      const ids = rawIds.filter((id) => mongoose.isValidObjectId(id));

      if (ids.length < 2) {
        return res.status(400).json({ ok: false, message: "Provide at least two scholarship IDs to compare." });
      }

      const [scholarships, profile, userDocs] = await Promise.all([
        Scholarship.find({ _id: { $in: ids }, ...PUBLISHED_SCHOLARSHIP_FILTER }).lean(),
        StudentProfile.findOne({ userId }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      const comparisons = scholarships.map((s) => {
        const eligibility = evaluateRules(s, profile, userDocs);
        return {
          scholarship: s,
          eligibility,
          rules: eligibility.rulesChecked,
        };
      });

      return res.json({ ok: true, comparisons });
    } catch (err) {
      console.error("Compare scholarships error:", err);
      return res.status(500).json({ ok: false, message: "Failed to compare scholarships." });
    }
  },

  /**
   * GET /api/student/scholarships/:id/checklist
   */
  async getChecklist(req, res) {
    try {
      const { id } = req.params;
      const userId = String(req.userId || req.user?._id);

      const [scholarship, profile, userDocs] = await Promise.all([
        Scholarship.findOne({ _id: id, ...PUBLISHED_SCHOLARSHIP_FILTER }).lean(),
        StudentProfile.findOne({ userId }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      const uploadedDocTypes = new Set(userDocs.map((d) => d.type));
      const requiredDocs = Array.isArray(scholarship.requiredDocuments)
        ? scholarship.requiredDocuments.filter(Boolean)
        : [];

      const docChecklist = requiredDocs.map((dt) => ({
        type: dt,
        label: DOC_TYPES[dt]?.label || dt,
        uploaded: uploadedDocTypes.has(dt),
      }));

      return res.json({
        ok: true,
        scholarshipTitle: scholarship.title,
        checklist: docChecklist,
      });
    } catch (err) {
      console.error("Get checklist error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch checklist." });
    }
  },
};

export default studentScholarshipsController;
