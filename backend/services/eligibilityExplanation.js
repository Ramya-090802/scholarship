/**
 * Deterministic Eligibility Explanation Builder (No AI)
 * Composes structured explanations and plainLanguage paragraphs in English, Telugu, and Hindi
 * strictly from ruleEngine evaluation results and confirmed scholarship ruleSources.
 */

import enPack from "../src/i18n/eligibility.en.js";
import tePack from "../src/i18n/eligibility.te.js";
import hiPack from "../src/i18n/eligibility.hi.js";

const PACKS = {
  en: enPack,
  te: tePack,
  hi: hiPack,
};

const PASS_SUMMARY_ORDER = {
  marks: 0,
  income: 1,
  state: 2,
  level: 3,
  category: 4,
  course: 5,
};

export const TEMPLATE_REVIEW_STATUS = {
  en: enPack.HUMAN_REVIEW_STATUS,
  te: tePack.HUMAN_REVIEW_STATUS,
  hi: hiPack.HUMAN_REVIEW_STATUS,
};

/**
 * Normalizes student preference or request parameter into "en" | "te" | "hi".
 */
export function normalizeLanguage(rawLang) {
  if (!rawLang) return "en";
  const val = String(rawLang).trim().toLowerCase();
  if (val === "te" || val.startsWith("te-") || val === "telugu") return "te";
  if (val === "hi" || val.startsWith("hi-") || val === "hindi") return "hi";
  return "en";
}

function getConfirmedRuleSource(scholarship, cond) {
  const sources = Array.isArray(scholarship?.ruleSources) ? scholarship.ruleSources : [];
  if (sources.length === 0) return null;

  const candidates = [cond.key, cond.rule, cond.label]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  const found = sources.find((src) => {
    if (!src || (!src.confirmedBy && !src.confirmedAt)) return false;
    const ruleKey = String(src.rule || "").trim().toLowerCase();
    return candidates.includes(ruleKey);
  });

  if (!found) return null;
  return {
    clause: found.clause ? String(found.clause).trim() : null,
    officialText: found.officialText ? String(found.officialText).trim() : null,
  };
}

function getConditionNoun(cond, pack) {
  const key = String(cond.key || "").trim().toLowerCase();
  if (cond.kind === "document") {
    if (key === "certificate" || key === "required_certificate") {
      return pack.CONDITION_NOUNS.certificate;
    }
    return cond.label || cond.rule || cond.key;
  }
  return pack.CONDITION_NOUNS[key] || String(cond.label || cond.rule || "").toLowerCase();
}

function buildConditionMessage(cond, pack) {
  const res = cond.result || (cond.missing ? "missing" : cond.passed ? "pass" : "fail");
  if (cond.kind === "document") {
    if (res === "pass") return pack.CONDITION_MESSAGES.docPass(cond);
    if (res === "pending") return pack.CONDITION_MESSAGES.docPending(cond);
    if (res === "rejected") return pack.CONDITION_MESSAGES.docRejected(cond);
    return pack.CONDITION_MESSAGES.docMissing(cond);
  }

  if (res === "pass") return pack.CONDITION_MESSAGES.passProfile(cond);
  if (res === "missing") return pack.CONDITION_MESSAGES.missingProfile(cond);
  if (cond.key === "marks" && cond.gap != null) return pack.CONDITION_MESSAGES.failMarks(cond);
  if (cond.key === "income" && cond.gap != null) return pack.CONDITION_MESSAGES.failIncome(cond);
  return pack.CONDITION_MESSAGES.failGeneric(cond);
}

/**
 * Builds deterministic explanation object for a ruleEngine evaluation result.
 * @param {object} result Output from ruleEngine.evaluate
 * @param {object} scholarship Scholarship document/object
 * @param {string} language Preferred language ("en" | "te" | "hi")
 */
export function buildExplanation(result = {}, scholarship = {}, language = "en") {
  const lang = normalizeLanguage(language);
  const pack = PACKS[lang] || PACKS.en;
  const status = result.status || (result.eligible ? "eligible" : "not_eligible");

  const rawConditions = Array.isArray(result.conditions)
    ? result.conditions
    : Array.isArray(result.rulesChecked)
    ? result.rulesChecked
    : [];

  const normalizedConditions = rawConditions.map((cond) => {
    const condResult = cond.result || (cond.missing ? "missing" : cond.passed ? "pass" : "fail");
    const enrichedCond = {
      ...cond,
      label: cond.label || cond.rule || cond.key || "Condition",
      result: condResult,
    };
    const confirmedSource = getConfirmedRuleSource(scholarship, enrichedCond);

    return {
      key: enrichedCond.key || null,
      kind: enrichedCond.kind || "profile",
      label: enrichedCond.label,
      officialRequirement:
        enrichedCond.officialRequirement || enrichedCond.requirement || enrichedCond.threshold || "",
      studentValue: enrichedCond.studentValue ?? "Not provided",
      result: condResult,
      clause: confirmedSource?.clause || null,
      officialText: confirmedSource?.officialText || pack.DEFAULT_OFFICIAL_TEXT,
      message: buildConditionMessage(enrichedCond, pack),
      _raw: enrichedCond,
    };
  });

  // 1. Passing conditions sentence (natural grouping, marks before income)
  const passedConditions = normalizedConditions
    .filter((c) => c.result === "pass")
    .sort((a, b) => {
      const oa = PASS_SUMMARY_ORDER[a.key] ?? 99;
      const ob = PASS_SUMMARY_ORDER[b.key] ?? 99;
      return oa - ob;
    });

  const sentences = [];
  if (normalizedConditions.length === 0) {
    sentences.push(pack.SENTENCES.noRestrictions);
  } else if (passedConditions.length > 0) {
    const passedNouns = passedConditions.map((c) => getConditionNoun(c._raw, pack));
    sentences.push(pack.SENTENCES.passedSummary(passedNouns));
  }

  let usedConnector = false;
  const takeConnector = () => {
    if (!usedConnector && passedConditions.length > 0) {
      usedConnector = true;
      return pack.SENTENCES.connectorHowever;
    }
    return "";
  };

  // 2. Failed conditions with exact numeric gap
  const failedConditions = normalizedConditions.filter((c) => c.result === "fail");
  for (const fc of failedConditions) {
    const raw = fc._raw;
    const connector = takeConnector();
    if (raw.key === "marks" && raw.gap != null) {
      sentences.push(pack.SENTENCES.failedMarks(connector, raw));
    } else if (raw.key === "income" && raw.gap != null) {
      sentences.push(pack.SENTENCES.failedIncome(connector, raw));
    } else {
      sentences.push(pack.SENTENCES.failedGeneric(connector, getConditionNoun(raw, pack), raw));
    }
  }

  // 3. Missing profile fields, missing documents, pending documents, rejected documents
  const missingProfile = normalizedConditions.filter((c) => c.kind === "profile" && c.result === "missing");
  if (missingProfile.length > 0) {
    const nouns = missingProfile.map((c) => getConditionNoun(c._raw, pack));
    sentences.push(pack.SENTENCES.missingFields(takeConnector(), nouns));
  }

  const missingDocs = normalizedConditions.filter((c) => c.kind === "document" && c.result === "missing");
  if (missingDocs.length > 0) {
    const docNouns = missingDocs.map((c) => getConditionNoun(c._raw, pack));
    sentences.push(pack.SENTENCES.missingDocs(takeConnector(), docNouns));
  }

  const pendingDocs = normalizedConditions.filter((c) => c.kind === "document" && c.result === "pending");
  if (pendingDocs.length > 0) {
    const docNouns = pendingDocs.map((c) => getConditionNoun(c._raw, pack));
    sentences.push(pack.SENTENCES.pendingDocs(takeConnector(), docNouns));
  }

  const rejectedDocs = normalizedConditions.filter((c) => c.kind === "document" && c.result === "rejected");
  if (rejectedDocs.length > 0) {
    const docNouns = rejectedDocs.map((c) => getConditionNoun(c._raw, pack));
    sentences.push(pack.SENTENCES.rejectedDocs(takeConnector(), docNouns));
  }

  // 4. Next step sentence
  if (status === "eligible") {
    sentences.push(pack.SENTENCES.nextStepEligible);
  } else if (status === "almost_eligible") {
    sentences.push(pack.SENTENCES.nextStepAlmostEligible);
  } else if (status === "not_eligible") {
    sentences.push(pack.SENTENCES.nextStepNotEligible);
  } else {
    // incomplete
    const fieldNouns = missingProfile.map((c) => getConditionNoun(c._raw, pack));
    const missingDocNouns = missingDocs.map((c) => getConditionNoun(c._raw, pack));
    const rejectedDocNouns = rejectedDocs.map((c) => getConditionNoun(c._raw, pack));

    if (fieldNouns.length > 0) {
      const hasDocIssues = missingDocs.length > 0 || pendingDocs.length > 0 || rejectedDocs.length > 0;
      sentences.push(pack.SENTENCES.nextStepCompleteProfile(fieldNouns, hasDocIssues));
    } else if (rejectedDocNouns.length > 0) {
      sentences.push(pack.SENTENCES.nextStepReuploadDocs(rejectedDocNouns));
    } else if (missingDocNouns.length > 0) {
      sentences.push(pack.SENTENCES.nextStepUploadDocs(missingDocNouns));
    } else if (pendingDocs.length > 0) {
      sentences.push(pack.SENTENCES.nextStepWaitVerification);
    }
  }

  const nextSteps = Array.isArray(result.missingItems)
    ? result.missingItems.map((item) => ({
        type: item.type,
        label: item.label,
        page: item.page,
      }))
    : [];

  return {
    headline: pack.HEADLINES[status] || pack.HEADLINES.incomplete,
    plainLanguage: sentences.join(" "),
    conditions: normalizedConditions.map(({ _raw, key, kind, ...rest }) => rest),
    nextSteps,
    language: lang,
    generatedBy: "template",
  };
}

export default {
  buildExplanation,
  normalizeLanguage,
  TEMPLATE_REVIEW_STATUS,
};
