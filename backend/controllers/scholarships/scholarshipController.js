import mongoose from "mongoose";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Document from "../../models/Document.js";
import StudentQuestion from "../../models/StudentQuestion.js";
import { checkEligibility, PUBLISHED_SCHOLARSHIP_FILTER } from "../../services/eligibility.js";
import { buildExplanation, normalizeLanguage } from "../../services/eligibilityExplanation.js";
import { tokenizeQuery } from "../../services/matching.js";

const allowedScholarshipFields = [
  "title", "provider", "description", "educationLevels", "eligibleCourses",
  "eligibleStates", "eligibleCategories", "minMarksPercentage",
  "maxFamilyIncome", "deadline", "amount", "amountPeriod", "status",
  "applicationUrl", "sourceUrl", "lastVerifiedAt", "isActive"
];

/**
 * Controller for scholarship discovery, criteria, and details
 */
export const scholarshipController = {
  /**
   * Search and filter scholarships
   */
  async getScholarships(req, res) {
    try {
      const { search, category, state, educationLevel } = req.query;
      const query = { ...PUBLISHED_SCHOLARSHIP_FILTER };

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
      let userDocs = [];
      if (req.userId) {
        [studentProfile, userDocs] = await Promise.all([
          StudentProfile.findOne({ userId: req.userId }).lean(),
          Document.find({ userId: req.userId }).lean(),
        ]);
      }

      const results = scholarships.map((s) => {
        const item = s.toObject();
        if (studentProfile) {
          const check = checkEligibility(item, studentProfile, userDocs);
          item.isEligible = check.eligible;
          item.eligibilityStatus = check.status;
          item.matchScore = check.matchScore;
          item.rulesChecked = check.rulesChecked;
          item.conditions = check.conditions;
          item.missingItems = check.missingItems;
          item.documentsStatus = check.documentsStatus;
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
      const scholarship = await Scholarship.findOne({ _id: req.params.id, ...PUBLISHED_SCHOLARSHIP_FILTER });
      if (!scholarship) {
        return res.status(404).json({ message: "Scholarship not found." });
      }

      const result = scholarship.toObject();
      if (req.userId) {
        const [studentProfile, userDocs] = await Promise.all([
          StudentProfile.findOne({ userId: req.userId }).lean(),
          Document.find({ userId: req.userId }).lean(),
        ]);
        if (studentProfile) {
          const check = checkEligibility(result, studentProfile, userDocs);
          result.isEligible = check.eligible;
          result.eligibilityStatus = check.status;
          result.matchScore = check.matchScore;
          result.rulesChecked = check.rulesChecked;
          result.conditions = check.conditions;
          result.missingItems = check.missingItems;
          result.documentsStatus = check.documentsStatus;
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
      const scholarship = await Scholarship.findOne({ _id: req.params.id, ...PUBLISHED_SCHOLARSHIP_FILTER });
      if (!scholarship) {
        return res.status(404).json({ message: "Scholarship not found." });
      }

      const [profile, userDocs] = await Promise.all([
        StudentProfile.findOne({ userId: req.userId }).lean(),
        Document.find({ userId: req.userId }).lean(),
      ]);
      const evaluation = checkEligibility(scholarship.toObject(), profile || {}, userDocs);
      const language = normalizeLanguage(req.query?.lang || req.query?.language || profile?.preferredLanguage);
      const explanation = buildExplanation(evaluation, scholarship.toObject(), language);
      return res.json({ ...evaluation, explanation });
    } catch (error) {
      console.error("Check eligibility error:", error);
      return res.status(500).json({ message: "Failed to evaluate eligibility." });
    }
  }
};

export default scholarshipController;

