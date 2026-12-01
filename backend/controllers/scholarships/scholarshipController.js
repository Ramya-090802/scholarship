import mongoose from "mongoose";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Document from "../../models/Document.js";
import StudentQuestion from "../../models/StudentQuestion.js";
import { evaluate } from "../../services/ruleEngine.js";
import { tokenizeQuery } from "../../services/matching.js";

const allowedScholarshipFields = [
  "title", "provider", "description", "educationLevels",
  "eligibleStates", "eligibleCategories", "minMarksPercentage",
  "maxFamilyIncome", "deadline", "amount", "amountPeriod", "status",
  "applicationUrl", "sourceUrl", "lastVerifiedAt", "isActive"
];

function checkEligibility(scholarship, profile) {
  const rules = [];
  let passed = 0;
  let total = 0;

  // Family income rule
  if (scholarship.maxFamilyIncome != null) {
    total++;
    const rawIncome = profile?.income != null ? Number(profile.income) : (profile?.annualFamilyIncome ?? profile?.familyIncome ?? null);
    const studentVal = rawIncome != null && !isNaN(rawIncome) ? rawIncome : null;
    const ok = studentVal != null && studentVal <= scholarship.maxFamilyIncome;
    const missing = studentVal == null;
    rules.push({
      rule: "Family income",
      clauseRef: "Official eligibility rule â€“ income limit",
      requirement: `Family income â‰¤ â‚¹${scholarship.maxFamilyIncome.toLocaleString("en-IN")}`,
      studentValue: studentVal != null ? `â‚¹${studentVal.toLocaleString("en-IN")}` : "Not provided",
      passed: ok,
      missing,
    });
    if (ok) passed++;
  }

  // Academic marks rule
  if (scholarship.minMarksPercentage != null) {
    total++;
    const rawMarks = profile?.marks != null ? Number(profile.marks) : (profile?.marksPercentage ?? null);
    const studentVal = rawMarks != null && !isNaN(rawMarks) ? rawMarks : null;
    const ok = studentVal != null && studentVal >= scholarship.minMarksPercentage;
    const missing = studentVal == null;
    rules.push({
      rule: "Academic marks",
      clauseRef: "Official eligibility rule â€“ minimum marks",
      requirement: `Minimum ${scholarship.minMarksPercentage}% in previous exam`,
      studentValue: studentVal != null ? `${studentVal}%` : "Not provided",
      passed: ok,
      missing,
    });
    if (ok) passed++;
  }

  // Education level rule
  if (scholarship.educationLevels && scholarship.educationLevels.length > 0) {
    total++;
    const studentVal = profile?.educationLevel || profile?.level || null;
    const ok = studentVal != null && scholarship.educationLevels.some(l => l.toLowerCase() === studentVal.toLowerCase());
    const missing = studentVal == null;
    rules.push({
      rule: "Education level",
      clauseRef: "Official eligibility rule â€“ course level",
      requirement: `Must be enrolled in: ${scholarship.educationLevels.join(", ")}`,
      studentValue: studentVal || "Not provided",
      passed: ok,
      missing,
    });
    if (ok) passed++;
  }

  // Category / Caste rule
  if (scholarship.eligibleCategories && scholarship.eligibleCategories.length > 0) {
    total++;
    const studentVal = profile?.category || null;
    const ok = studentVal != null && (
      scholarship.eligibleCategories.includes("All") ||
      scholarship.eligibleCategories.some(c => c.toLowerCase() === studentVal.toLowerCase())
    );
    const missing = studentVal == null;
    rules.push({
      rule: "Category / caste",
      clauseRef: "Official eligibility rule â€“ eligible categories",
      requirement: `Eligible categories: ${scholarship.eligibleCategories.join(", ")}`,
      studentValue: studentVal || "Not provided",
      passed: ok,
      missing,
    });
    if (ok) passed++;
  }

  // State rule
  if (scholarship.eligibleStates && scholarship.eligibleStates.length > 0 && !scholarship.eligibleStates.includes("All")) {
    total++;
    const studentVal = profile?.state || null;
    const ok = studentVal != null && scholarship.eligibleStates.some(s => s.toLowerCase() === studentVal.toLowerCase());
    const missing = studentVal == null;
    rules.push({
      rule: "Domicile / State",
      clauseRef: "Official eligibility rule â€“ state domicile",
      requirement: `Eligible states: ${scholarship.eligibleStates.join(", ")}`,
      studentValue: studentVal || "Not provided",
      passed: ok,
      missing,
    });
    if (ok) passed++;
  }

  const matchScore = total === 0 ? 100 : Math.round((passed / total) * 100);
  const eligible = total === 0 || passed === total;
  return { eligible, matchScore, rulesChecked: rules };
}

/**
 * Controller for scholarship discovery, criteria, and details
 */
export const scholarshipController = {
  /**
   * Search and filter scholarships
   */
  async getScholarships(req, res) {
    try {
      const { search, category, state, educationLevel, status } = req.query;
      const query = { isActive: { $ne: false } };

      if (status) query.status = status;
      if (category && category !== "All") query.eligibleCategories = category;
      if (state && state !== "All") query.eligibleStates = state;
      if (educationLevel && educationLevel !== "All") query.educationLevels = educationLevel;

      if (search) {
        query.$or = [
          { title: { $regex: search, $options: "i" } },
          { provider: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
        ];
      }

      let scholarships = await Scholarship.find(query).sort({ deadline: 1 }).limit(100);

      // If student is logged in, attach personalized eligibility check
      let studentProfile = null;
      if (req.userId) {
        studentProfile = await StudentProfile.findOne({ userId: req.userId }).lean();
      }

      const results = scholarships.map((s) => {
        const item = s.toObject();
        if (studentProfile) {
          const check = checkEligibility(item, studentProfile);
          item.isEligible = check.eligible;
          item.matchScore = check.matchScore;
          item.rulesChecked = check.rulesChecked;
        }
        return item;
      });

      return res.json({ scholarships: results, count: results.length });
    } catch (error) {
      console.error("Get scholarships error:", error);
      return res.status(500).json({ message: "Failed to fetch scholarships." });
    }
  },

  /**
   * Get single scholarship by ID
   */
  async getScholarshipById(req, res) {
    try {
      const scholarship = await Scholarship.findById(req.params.id);
      if (!scholarship) {
        return res.status(404).json({ message: "Scholarship not found." });
      }

      const result = scholarship.toObject();
      if (req.userId) {
        const studentProfile = await StudentProfile.findOne({ userId: req.userId }).lean();
        if (studentProfile) {
          const check = checkEligibility(result, studentProfile);
          result.isEligible = check.eligible;
          result.matchScore = check.matchScore;
          result.rulesChecked = check.rulesChecked;
        }
      }

      return res.json({ scholarship: result });
    } catch (error) {
      console.error("Get scholarship error:", error);
      return res.status(500).json({ message: "Failed to fetch scholarship details." });
    }
  },

  /**
   * Evaluate eligibility clause by clause
   */
  async checkEligibility(req, res) {
    try {
      const scholarship = await Scholarship.findById(req.params.id);
      if (!scholarship) {
        return res.status(404).json({ message: "Scholarship not found." });
      }

      const profile = await StudentProfile.findOne({ userId: req.userId }).lean();
      const evaluation = checkEligibility(scholarship.toObject(), profile || {});
      return res.json(evaluation);
    } catch (error) {
      console.error("Check eligibility error:", error);
      return res.status(500).json({ message: "Failed to evaluate eligibility." });
    }
  }
};

export default scholarshipController;

