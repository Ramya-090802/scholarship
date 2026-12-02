/**
 * Shared deterministic eligibility module built on services/ruleEngine.js.
 * Unifies rule evaluation across scholarship routes, recommendation routes, and controllers.
 */

import {
  evaluate,
  hasStateRestriction,
  hasCategoryRestriction,
} from "./ruleEngine.js";

export const PUBLISHED_SCHOLARSHIP_FILTER = {
  status: "published",
  isActive: { $ne: false },
};

export { evaluate, hasStateRestriction, hasCategoryRestriction };

/**
 * Evaluates student profile eligibility for a scholarship.
 * Preserves the rule-engine response shape consumed by scholarship routes/controllers.
 */
export function checkEligibility(scholarship, profile = {}) {
  return evaluate(scholarship, profile || {});
}

const RULE_NAME_MAP = {
  "Education level": "Education",
  "State residency": "State",
  "Social category": "Category",
  "Academic marks": "Marks",
  "Family income": "Income",
};

function describeCheckReason(rule) {
  switch (rule.rule) {
    case "Education level":
      if (rule.missing) return "Education level is missing";
      return rule.passed ? "Education level matches" : "Education level does not match";
    case "State residency":
      if (rule.missing) return "Student state is missing";
      return rule.passed ? "Student state matches" : "Student state is not eligible";
    case "Social category":
      if (rule.missing) return "Category information is missing";
      return rule.passed ? "Category matches" : "Category does not match";
    case "Academic marks":
      if (rule.missing) return "Academic marks are missing";
      return rule.passed
        ? "Academic marks requirement satisfied"
        : `Required marks: ${rule.threshold?.replace(/^≥\s*/, "") || ""}`.trim();
    case "Family income":
      if (rule.missing) return "Family income information is missing";
      return rule.passed
        ? "Family income requirement satisfied"
        : `Maximum annual income allowed: ${rule.threshold?.replace(/^≤\s*/, "") || ""}`.trim();
    default:
      if (rule.missing) return `${rule.rule} is missing`;
      return rule.passed ? `${rule.rule} matches` : `${rule.rule} does not match`;
  }
}

/**
 * Evaluates recommendation eligibility (rules + deadline) preserving the
 * { status, checks, reasons } shape used by /api/recommendations.
 */
export function checkRecommendationEligibility(student, scholarship) {
  const result = evaluate(scholarship, student || {});
  const checks = result.rulesChecked.map((rule) => ({
    name: RULE_NAME_MAP[rule.rule] || rule.rule,
    status: rule.missing ? "unknown" : rule.passed ? "pass" : "fail",
    reason: describeCheckReason(rule),
  }));

  if (scholarship.deadline) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const deadline = new Date(scholarship.deadline);
    deadline.setHours(0, 0, 0, 0);

    if (deadline < today) {
      checks.push({ name: "Deadline", status: "fail", reason: "Application deadline has passed" });
    } else {
      checks.push({ name: "Deadline", status: "pass", reason: "Application deadline has not passed" });
    }
  }

  const failed = checks.some((c) => c.status === "fail");
  const unknown = checks.some((c) => c.status === "unknown");

  let status = "eligible";
  if (failed) {
    status = "not_eligible";
  } else if (unknown) {
    status = "needs_information";
  }

  return {
    status,
    checks,
    reasons: checks.map((c) => c.reason),
  };
}

export default {
  PUBLISHED_SCHOLARSHIP_FILTER,
  evaluate,
  hasStateRestriction,
  hasCategoryRestriction,
  checkEligibility,
  checkRecommendationEligibility,
};
