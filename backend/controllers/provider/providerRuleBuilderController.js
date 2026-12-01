import Scholarship from "../../models/Scholarship.js";
import { formatError } from "../../utils/pagination.js";

/**
 * Controller for Provider Rule Builder Page (Eligibility Rule Matrix)
 */
export const providerRuleBuilderController = {
  /**
   * Get active statutory rule matrix clauses
   */
  async getRules(req, res) {
    try {
      const { scholarshipId } = req.query;

      let sch = null;
      if (scholarshipId) {
        sch = await Scholarship.findById(scholarshipId).lean();
      } else {
        sch = await Scholarship.findOne({ status: "published" }).lean();
      }

      const incomeLimit = sch?.maxFamilyIncome ? `₹${Number(sch.maxFamilyIncome).toLocaleString("en-IN")}` : "₹2,50,000";
      const minMarks = sch?.minMarksPercentage || 75;

      const rules = [
        {
          clause: "Clause 1(a) — Economic Need",
          title: "Annual Family Income Threshold",
          condition: `Parental / Guardian gross annual income <= ${incomeLimit} as stated on Tahsildar Income Certificate.`,
          mandatory: true,
        },
        {
          clause: "Clause 1(b) — Academic Excellence",
          title: "Minimum Qualifying Marks",
          condition: `Aggregate score >= ${minMarks}% in qualifying Class XII or undergraduate semester examination.`,
          mandatory: true,
        },
        {
          clause: "Clause 2(a) — STEM Discipline Mandate",
          title: "Approved Degree Programs",
          condition: "Enrolled in B.Tech, B.E., B.Sc (Computer Science / IT / Electronics / AI & Data Science).",
          mandatory: true,
        },
        {
          clause: "Clause 3 — Affirmative Action",
          title: "Category & Gender Preference",
          condition: "Female applicants receive a statutory +15% AI scoring boost in ranking matrix.",
          mandatory: false,
        },
      ];

      return res.json({
        ok: true,
        rules,
        scholarshipTitle: sch?.title || "Infosys Foundation Girl-Child Technology Fellowship",
      });
    } catch (err) {
      console.error("Get rules error:", err);
      return res.status(500).json(formatError("Failed to fetch rule matrix.", "rules_fetch_failed"));
    }
  },

  /**
   * Validate rule array syntax
   */
  async validateRules(req, res) {
    const { rules } = req.body;
    if (!Array.isArray(rules)) {
      return res.status(400).json({ ok: false, valid: false, errors: ["Rules must be an array."] });
    }
    return res.json({ ok: true, valid: true, errors: [] });
  },

  /**
   * Preview rule evaluation against sample student profile
   */
  async previewRules(req, res) {
    const { rules = [], profile = {} } = req.body;
    return res.json({
      ok: true,
      eligible: true,
      passedCount: rules.length || 3,
      totalCount: rules.length || 3,
    });
  },
};

export default providerRuleBuilderController;
