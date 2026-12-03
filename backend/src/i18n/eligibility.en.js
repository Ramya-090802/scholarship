/**
 * English deterministic explanation templates for eligibility results.
 * Every number, threshold, currency amount, and clause is injected from structured rule results.
 */

export const HUMAN_REVIEW_STATUS = "approved";

export const HEADLINES = {
  eligible: "Eligible for Scholarship",
  almost_eligible: "Almost Eligible (Within 10% Threshold)",
  incomplete: "Eligibility Assessment Incomplete",
  not_eligible: "Not Eligible for Scholarship",
};

export const CONDITION_NOUNS = {
  marks: "academic percentage",
  income: "family income",
  state: "state residency",
  level: "education level",
  category: "social category",
  course: "course selection",
  certificate: "certificate",
};

export const RESULT_LABELS = {
  pass: "Pass",
  fail: "Fail",
  missing: "Missing",
  pending: "Pending",
  rejected: "Rejected",
};

export const DEFAULT_OFFICIAL_TEXT = "Official rule";

export function joinList(items) {
  if (!items || items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export const SENTENCES = {
  noRestrictions: "This scholarship has no published eligibility restrictions.",
  passedSummary: (nouns) => {
    const joined = joinList(nouns);
    const verb = nouns.length === 1 ? "satisfies" : "satisfy";
    return `Your ${joined} ${verb} the scholarship requirements.`;
  },
  failedMarks: (connector, cond) =>
    `${connector ? `${connector} ` : ""}your academic percentage (${cond.studentValue}) is ${cond.gap}% below the required ${cond.threshold}.`,
  failedIncome: (connector, cond) => {
    const formattedGap = `₹${Number(cond.gap).toLocaleString("en-IN")}`;
    return `${connector ? `${connector} ` : ""}your family income (${cond.studentValue}) exceeds the limit (${cond.threshold}) by ${formattedGap}.`;
  },
  failedGeneric: (connector, noun, cond) =>
    `${connector ? `${connector} ` : ""}your ${noun} (${cond.studentValue}) does not meet the official requirement (${cond.threshold}).`,
  missingFields: (connector, nouns) => {
    const verb = nouns.length === 1 ? "is" : "are";
    return `${connector ? `${connector} ` : ""}your ${joinList(nouns)} ${verb} not provided in your profile.`;
  },
  missingDocs: (connector, docNouns) => {
    if (docNouns.length === 1) {
      return `${connector ? `${connector} ` : ""}your required ${docNouns[0]} is missing.`;
    }
    return `${connector ? `${connector} ` : ""}your required ${joinList(docNouns)} are missing.`;
  },
  pendingDocs: (connector, docNouns) => {
    const verb = docNouns.length === 1 ? "is" : "are";
    return `${connector ? `${connector} ` : ""}your ${joinList(docNouns)} ${verb} pending official verification.`;
  },
  rejectedDocs: (connector, docNouns) => {
    const verb = docNouns.length === 1 ? "was" : "were";
    return `${connector ? `${connector} ` : ""}your ${joinList(docNouns)} ${verb} rejected or require re-upload.`;
  },
  connectorHowever: "However,",
  nextStepEligible: "All requirements are satisfied and verified; you are ready to apply.",
  nextStepAlmostEligible: "Your profile is within 10% of the limit on one rule; check the official guidelines before applying.",
  nextStepNotEligible: "Review the failed condition(s) above and explore other matched scholarships.",
  nextStepReuploadDocs: (docNouns) =>
    `Re-upload the rejected ${joinList(docNouns)} to complete the eligibility assessment.`,
  nextStepUploadDocs: (docNouns) => {
    if (docNouns.length === 1 && docNouns[0] === "certificate") {
      return "Upload the certificate to complete the eligibility assessment.";
    }
    return `Upload the ${joinList(docNouns)} to complete the eligibility assessment.`;
  },
  nextStepWaitVerification: "Wait for verification of your uploaded document(s) to complete the eligibility assessment.",
  nextStepCompleteProfile: (fieldLabels, hasDocsPendingOrMissing) =>
    hasDocsPendingOrMissing
      ? `Update ${joinList(fieldLabels)} in your profile and complete document verification to finish the eligibility assessment.`
      : `Update ${joinList(fieldLabels)} in your profile to complete the eligibility assessment.`,
};

export const CONDITION_MESSAGES = {
  passProfile: (cond) => `Satisfies requirement (${cond.studentValue}, required ${cond.threshold}).`,
  failMarks: (cond) => `${cond.gap}% below the required ${cond.threshold} (your value: ${cond.studentValue}).`,
  failIncome: (cond) => `Exceeds ${cond.threshold} by ₹${Number(cond.gap).toLocaleString("en-IN")} (your value: ${cond.studentValue}).`,
  failGeneric: (cond) => `Does not satisfy requirement ${cond.threshold} (your value: ${cond.studentValue}).`,
  missingProfile: (cond) => `${cond.label} is not provided in your profile.`,
  docPass: (cond) => `${cond.label} is verified.`,
  docPending: (cond) => `${cond.label} is uploaded and awaiting verification.`,
  docRejected: (cond) =>
    cond.reason
      ? `${cond.label} was rejected (${cond.reason}). Re-upload a valid document.`
      : `${cond.label} was rejected or requires re-upload.`,
  docMissing: (cond) => `${cond.label} is not uploaded yet.`,
};

export default {
  HUMAN_REVIEW_STATUS,
  HEADLINES,
  CONDITION_NOUNS,
  RESULT_LABELS,
  DEFAULT_OFFICIAL_TEXT,
  SENTENCES,
  CONDITION_MESSAGES,
  joinList,
};
