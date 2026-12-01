import mongoose from "mongoose";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Application from "../../models/Application.js";
import SavedScholarship from "../../models/SavedScholarship.js";
import Document from "../../models/Document.js";
import { evaluate as evaluateRules } from "../../services/ruleEngine.js";
import { getDaysLeft } from "../../utils/timezone.js";
import { DOC_TYPES } from "../../config/documentTypes.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

/**
 * Builds detailed rules array for frontend breakdown table
 */
function buildDetailedRules(scholarship, profile) {
  const rules = [];

  // 1. Family Income Rule
  if (scholarship.maxFamilyIncome != null) {
    const rawIncome = profile?.income != null ? Number(profile.income) : (profile?.annualFamilyIncome ?? profile?.familyIncome ?? null);
    const studentVal = rawIncome != null && !isNaN(rawIncome) ? rawIncome : null;
    const ok = studentVal != null && studentVal <= scholarship.maxFamilyIncome;
    const missing = studentVal == null;
    rules.push({
      rule: "Family income",
      clauseRef: "Official eligibility rule – income limit",
      requirement: `Family income ≤ ₹${Number(scholarship.maxFamilyIncome).toLocaleString("en-IN")}`,
      studentValue: studentVal != null ? `₹${Number(studentVal).toLocaleString("en-IN")}` : "Not provided",
      passed: missing ? null : ok,
      missing,
    });
  }

  // 2. Academic Marks Rule
  if (scholarship.minMarksPercentage != null && scholarship.minMarksPercentage > 0) {
    const rawMarks = profile?.marks != null ? Number(profile.marks) : (profile?.marksPercentage != null ? Number(profile.marksPercentage) : null);
    const studentVal = rawMarks != null && !isNaN(rawMarks) ? rawMarks : null;
    const ok = studentVal != null && studentVal >= scholarship.minMarksPercentage;
    const missing = studentVal == null;
    rules.push({
      rule: "Academic marks",
      clauseRef: "Official eligibility rule – minimum marks",
      requirement: `Minimum ${scholarship.minMarksPercentage}% in previous exam`,
      studentValue: studentVal != null ? `${studentVal}%` : "Not provided",
      passed: missing ? null : ok,
      missing,
    });
  }

  // 3. Education Level Rule
  if (scholarship.educationLevels && scholarship.educationLevels.length > 0) {
    const level = (profile?.educationLevel || profile?.level || "").trim().toLowerCase();
    const ok = level ? scholarship.educationLevels.some((l) => l.toLowerCase() === level) : false;
    const missing = !level;
    rules.push({
      rule: "Education level",
      clauseRef: "Official eligibility rule – course level",
      requirement: scholarship.educationLevels.join(", "),
      studentValue: level || "Not provided",
      passed: missing ? null : ok,
      missing,
    });
  }

  // 4. Category / Caste Rule
  if (scholarship.eligibleCategories && scholarship.eligibleCategories.length > 0) {
    const category = (profile?.category || "").trim();
    const ok = category && category !== "Prefer not to say"
      ? scholarship.eligibleCategories.some((c) => c.toLowerCase() === category.toLowerCase())
      : false;
    const missing = !category || category === "Prefer not to say";
    rules.push({
      rule: "Category / caste",
      clauseRef: "Official eligibility rule – eligible categories",
      requirement: scholarship.eligibleCategories.join(", "),
      studentValue: category || "Not provided",
      passed: missing ? null : ok,
      missing,
    });
  }

  // 5. State Residency Rule (if specified)
  if (scholarship.eligibleStates && scholarship.eligibleStates.length > 0) {
    const state = (profile?.state || "").trim().toLowerCase();
    const ok = state ? scholarship.eligibleStates.some((s) => s.toLowerCase() === state) : false;
    const missing = !state;
    rules.push({
      rule: "State residency",
      clauseRef: "Official eligibility rule – state domicile",
      requirement: scholarship.eligibleStates.join(", "),
      studentValue: profile?.state || "Not provided",
      passed: missing ? null : ok,
      missing,
    });
  }

  return rules;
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
      const [profile, userApps, savedRecords, allScholarships] = await Promise.all([
        StudentProfile.findOne({ userId }).lean(),
        Application.find({ $or: [{ studentId: userId }, { userId }] }).lean(),
        SavedScholarship.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
        Scholarship.find({
          $or: [{ status: "published" }, { isActive: true }],
        }).sort({ deadline: 1 }).lean(),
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
        const evalRes = evaluateRules(s, profile);
        const detailedRules = buildDetailedRules(s, profile);
        const daysLeft = getDaysLeft(s.deadline);
        const app = appByScholarship.get(String(s._id)) || null;
        const isSaved = savedSet.has(String(s._id));

        return {
          _id: String(s._id),
          id: String(s._id),
          title: s.title,
          provider: s.provider,
          description: s.description,
          amount: s.amount ? `₹${Number(s.amount).toLocaleString("en-IN")}/${s.amountPeriod || "year"}` : "₹50,000/year",
          rawAmount: s.amount || 50000,
          amountPeriod: s.amountPeriod || "year",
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
          requiredDocuments: s.requiredDocuments || ["marksheet", "income_certificate", "id_proof"],
          sourceUrl: s.sourceUrl || null,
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
        Scholarship.findById(id).lean(),
        StudentProfile.findOne({ userId }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      const evalRes = evaluateRules(scholarship, profile);
      const detailedRules = buildDetailedRules(scholarship, profile);

      const reqDocs = scholarship.requiredDocuments || ["marksheet", "income_certificate", "id_proof"];
      const uploadedTypes = new Set(userDocs.map((d) => d.type));
      const missingDocs = reqDocs.filter((d) => !uploadedTypes.has(d));

      return res.json({
        ok: true,
        scholarship: {
          ...scholarship,
          daysLeft: getDaysLeft(scholarship.deadline),
        },
        eligibilityStatus: evalRes.status,
        status: evalRes.status,
        eligible: evalRes.eligible,
        matchScore: evalRes.matchScore,
        conditionsMet: evalRes.conditionsMet,
        rulesChecked: detailedRules,
        rules: detailedRules,
        missingDocuments: missingDocs,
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

      const scholarship = await Scholarship.findById(scholarshipId);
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
        .filter((s) => s.scholarshipId)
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

      const [scholarships, profile] = await Promise.all([
        Scholarship.find({ _id: { $in: ids } }).lean(),
        StudentProfile.findOne({ userId }).lean(),
      ]);

      const comparisons = scholarships.map((s) => ({
        scholarship: s,
        eligibility: evaluateRules(s, profile),
        rules: buildDetailedRules(s, profile),
      }));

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
        Scholarship.findById(id).lean(),
        StudentProfile.findOne({ userId }).lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      if (!scholarship) {
        return res.status(404).json({ ok: false, message: "Scholarship not found." });
      }

      const uploadedDocTypes = new Set(userDocs.map((d) => d.type));
      const requiredDocs = scholarship.requiredDocuments || ["marksheet", "income_certificate", "id_proof"];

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
