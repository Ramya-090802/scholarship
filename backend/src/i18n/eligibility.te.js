/**
 * Telugu deterministic explanation templates for eligibility results.
 * STATUS: needs human review — please verify Telugu phrasing before production release.
 * Every number, threshold, currency amount, and clause is injected from structured rule results.
 */

export const HUMAN_REVIEW_STATUS = "needs human review";

export const HEADLINES = {
  eligible: "స్కాలర్‌షిప్‌కు అర్హులు",
  almost_eligible: "దాదాపు అర్హులు (10% పరిధిలో ఉన్నారు)",
  incomplete: "అర్హత పరిశీలన అసంపూర్తిగా ఉంది",
  not_eligible: "స్కాలర్‌షిప్‌కు అర్హులు కాదు",
};

export const CONDITION_NOUNS = {
  marks: "విద్యా మార్కుల శాతం",
  income: "కుటుంబ ఆదాయం",
  state: "రాష్ట్ర నివాసం",
  level: "విద్యా స్థాయి",
  category: "సామాజిక వర్గం",
  course: "కోర్సు వివరాలు",
  certificate: "ధృవపత్రం",
};

export const RESULT_LABELS = {
  pass: "అర్హం (Pass)",
  fail: "అనర్హం (Fail)",
  missing: "లేదు (Missing)",
  pending: "పెండింగ్ (Pending)",
  rejected: "తిరస్కరించబడింది (Rejected)",
};

export const DEFAULT_OFFICIAL_TEXT = "Official rule";

export function joinList(items) {
  if (!items || items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} మరియు ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} మరియు ${items[items.length - 1]}`;
}

export const SENTENCES = {
  noRestrictions: "ఈ స్కాలర్‌షిప్‌కు ప్రచురించబడిన ప్రత్యేక అర్హత పరిమితులు లేవు.",
  passedSummary: (nouns) =>
    `మీ ${joinList(nouns)} స్కాలర్‌షిప్ నిబంధనలకు సరిపోతున్నాయి.`,
  failedMarks: (connector, cond) =>
    `${connector ? `${connector} ` : ""}మీ విద్యా మార్కుల శాతం (${cond.studentValue}) కనీస అవసరమైన ${cond.threshold} కంటే ${cond.gap}% తక్కువగా ఉంది.`,
  failedIncome: (connector, cond) => {
    const formattedGap = `₹${Number(cond.gap).toLocaleString("en-IN")}`;
    return `${connector ? `${connector} ` : ""}మీ కుటుంబ ఆదాయం (${cond.studentValue}) గరిష్ట పరిమితి (${cond.threshold}) కంటే ${formattedGap} ఎక్కువగా ఉంది.`;
  },
  failedGeneric: (connector, noun, cond) =>
    `${connector ? `${connector} ` : ""}మీ ${noun} (${cond.studentValue}) అధికారిక నిబంధనకు (${cond.threshold}) సరిపోలడం లేదు.`,
  missingFields: (connector, nouns) =>
    `${connector ? `${connector} ` : ""}మీ ప్రొఫైల్‌లో ${joinList(nouns)} నమోదు చేయలేదు.`,
  missingDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}అవసరమైన ${joinList(docNouns)} అప్‌లోడ్ చేయలేదు.`,
  pendingDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}మీ ${joinList(docNouns)} ధృవీకరణ కోసం పెండింగ్‌లో ఉన్నాయి.`,
  rejectedDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}మీ ${joinList(docNouns)} తిరస్కరించబడ్డాయి లేదా మళ్లీ అప్‌లోడ్ చేయాలి.`,
  connectorHowever: "అయితే,",
  nextStepEligible: "అన్ని నిబంధనలు మరియు పత్రాలు ధృవీకరించబడ్డాయి; మీరు దరఖాస్తు చేసుకోవచ్చు.",
  nextStepAlmostEligible: "ఒక నిబంధన 10% పరిధిలో ఉన్నందున దరఖాస్తు చేసే ముందు అధికారిక మార్గదర్శకాలను పరిశీలించండి.",
  nextStepNotEligible: "పై విఫలమైన నిబంధనలను చూసి మీ ప్రొఫైల్‌కు సరిపోయే ఇతర స్కాలర్‌షిప్‌లను పరిశీలించండి.",
  nextStepReuploadDocs: (docNouns) =>
    `అర్హత పరిశీలనను పూర్తి చేయడానికి తిరస్కరించబడిన ${joinList(docNouns)} మళ్లీ అప్‌లోడ్ చేయండి.`,
  nextStepUploadDocs: (docNouns) =>
    `అర్హత పరిశీలనను పూర్తి చేయడానికి ${joinList(docNouns)} అప్‌లోడ్ చేయండి.`,
  nextStepWaitVerification: "అర్హత పరిశీలన పూర్తి కావడానికి మీ పత్రాల ధృవీకరణ కోసం వేచి ఉండండి.",
  nextStepCompleteProfile: (fieldLabels, hasDocsPendingOrMissing) =>
    hasDocsPendingOrMissing
      ? `అర్హత పరిశీలన పూర్తి చేయడానికి మీ ప్రొఫైల్‌లో ${joinList(fieldLabels)} నవీకరించి పత్రాల ధృవీకరణను పూర్తి చేయండి.`
      : `అర్హత పరిశీలన పూర్తి చేయడానికి మీ ప్రొఫైల్‌లో ${joinList(fieldLabels)} నవీకరించండి.`,
};

export const CONDITION_MESSAGES = {
  passProfile: (cond) => `నిబంధనను సంతృప్తిపరుస్తుంది (${cond.studentValue}, అవసరం ${cond.threshold}).`,
  failMarks: (cond) => `అవసరమైన ${cond.threshold} కంటే ${cond.gap}% తక్కువ (మీ విలువ: ${cond.studentValue}).`,
  failIncome: (cond) => `${cond.threshold} పరిమితి కంటే ₹${Number(cond.gap).toLocaleString("en-IN")} ఎక్కువ (మీ విలువ: ${cond.studentValue}).`,
  failGeneric: (cond) => `నిబంధన ${cond.threshold} కు సరిపోలలేదు (మీ విలువ: ${cond.studentValue}).`,
  missingProfile: (cond) => `మీ ప్రొఫైల్‌లో ${cond.label} నమోదు చేయలేదు.`,
  docPass: (cond) => `${cond.label} ధృవీకరించబడింది.`,
  docPending: (cond) => `${cond.label} అప్‌లోడ్ చేయబడింది, ధృవీకరణ పెండింగ్‌లో ఉంది.`,
  docRejected: (cond) =>
    cond.reason
      ? `${cond.label} తిరస్కరించబడింది (${cond.reason}). దయచేసి మళ్లీ అప్‌లోడ్ చేయండి.`
      : `${cond.label} తిరస్కరించబడింది లేదా మళ్లీ అప్‌లోడ్ అవసరం.`,
  docMissing: (cond) => `${cond.label} ఇంకా అప్‌లోడ్ చేయలేదు.`,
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
