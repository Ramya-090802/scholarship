/**
 * Hindi deterministic explanation templates for eligibility results.
 * STATUS: needs human review — please verify Hindi phrasing before production release.
 * Every number, threshold, currency amount, and clause is injected from structured rule results.
 */

export const HUMAN_REVIEW_STATUS = "needs human review";

export const HEADLINES = {
  eligible: "छात्रवृत्ति के लिए पात्र",
  almost_eligible: "लगभग पात्र (10% सीमा के भीतर)",
  incomplete: "पात्रता मूल्यांकन अधूरा है",
  not_eligible: "छात्रवृत्ति के लिए पात्र नहीं",
};

export const CONDITION_NOUNS = {
  marks: "शैक्षणिक प्रतिशत",
  income: "पारिवारिक आय",
  state: "राज्य निवास",
  level: "शिक्षा स्तर",
  category: "सामाजिक श्रेणी",
  course: "पाठ्यक्रम विवरण",
  certificate: "प्रमाणपत्र",
};

export const RESULT_LABELS = {
  pass: "उत्तीर्ण (Pass)",
  fail: "असफल (Fail)",
  missing: "अनुपलब्ध (Missing)",
  pending: "सत्यापन लंबित (Pending)",
  rejected: "अस्वीकृत (Rejected)",
};

export const DEFAULT_OFFICIAL_TEXT = "Official rule";

export function joinList(items) {
  if (!items || items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} और ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} और ${items[items.length - 1]}`;
}

export const SENTENCES = {
  noRestrictions: "इस छात्रवृत्ति के लिए कोई प्रकाशित पात्रता प्रतिबंध नहीं हैं।",
  passedSummary: (nouns) =>
    `आपका ${joinList(nouns)} छात्रवृत्ति की आवश्यकताओं को पूरा करता है।`,
  failedMarks: (connector, cond) =>
    `${connector ? `${connector} ` : ""}आपका शैक्षणिक प्रतिशत (${cond.studentValue}) आवश्यक न्यूनतम ${cond.threshold} से ${cond.gap}% कम है।`,
  failedIncome: (connector, cond) => {
    const formattedGap = `₹${Number(cond.gap).toLocaleString("en-IN")}`;
    return `${connector ? `${connector} ` : ""}आपकी पारिवारिक आय (${cond.studentValue}) निर्धारित सीमा (${cond.threshold}) से ${formattedGap} अधिक है।`;
  },
  failedGeneric: (connector, noun, cond) =>
    `${connector ? `${connector} ` : ""}आपका ${noun} (${cond.studentValue}) आधिकारिक आवश्यकता (${cond.threshold}) से मेल नहीं खाता।`,
  missingFields: (connector, nouns) =>
    `${connector ? `${connector} ` : ""}आपकी प्रोफ़ाइल में ${joinList(nouns)} दर्ज नहीं है।`,
  missingDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}आपका आवश्यक ${joinList(docNouns)} अपलोड नहीं किया गया है।`,
  pendingDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}आपका ${joinList(docNouns)} आधिकारिक सत्यापन के लिए लंबित है।`,
  rejectedDocs: (connector, docNouns) =>
    `${connector ? `${connector} ` : ""}आपका ${joinList(docNouns)} अस्वीकृत कर दिया गया है या पुनः अपलोड आवश्यक है।`,
  connectorHowever: "हालांकि,",
  nextStepEligible: "सभी नियम और दस्तावेज़ सत्यापित हैं; आप आवेदन करने के लिए तैयार हैं।",
  nextStepAlmostEligible: "एक नियम 10% सीमा के भीतर है; आवेदन करने से पहले आधिकारिक दिशानिर्देश जांचें।",
  nextStepNotEligible: "ऊपर दिए गए असफल नियमों की समीक्षा करें और अपनी प्रोफ़ाइल से मेल खाने वाली अन्य छात्रवृत्तियां देखें।",
  nextStepReuploadDocs: (docNouns) =>
    `पात्रता मूल्यांकन पूरा करने के लिए अस्वीकृत ${joinList(docNouns)} को पुनः अपलोड करें।`,
  nextStepUploadDocs: (docNouns) =>
    `पात्रता मूल्यांकन पूरा करने के लिए ${joinList(docNouns)} अपलोड करें।`,
  nextStepWaitVerification: "पात्रता मूल्यांकन पूरा होने के लिए अपलोड किए गए दस्तावेज़ों के सत्यापन की प्रतीक्षा करें।",
  nextStepCompleteProfile: (fieldLabels, hasDocsPendingOrMissing) =>
    hasDocsPendingOrMissing
      ? `पात्रता मूल्यांकन पूरा करने के लिए अपनी प्रोफ़ाइल में ${joinList(fieldLabels)} अपडेट करें और आवश्यक दस्तावेज़ सत्यापित कराएं।`
      : `पात्रता मूल्यांकन पूरा करने के लिए अपनी प्रोफ़ाइल में ${joinList(fieldLabels)} अपडेट करें।`,
};

export const CONDITION_MESSAGES = {
  passProfile: (cond) => `आवश्यकता पूरी होती है (${cond.studentValue}, आवश्यक ${cond.threshold})।`,
  failMarks: (cond) => `आवश्यक ${cond.threshold} से ${cond.gap}% कम (आपका मान: ${cond.studentValue})।`,
  failIncome: (cond) => `सीमा ${cond.threshold} से ₹${Number(cond.gap).toLocaleString("en-IN")} अधिक (आपका मान: ${cond.studentValue})।`,
  failGeneric: (cond) => `नियम ${cond.threshold} को पूरा नहीं करता (आपका मान: ${cond.studentValue})।`,
  missingProfile: (cond) => `प्रोफ़ाइल में ${cond.label} दर्ज नहीं है।`,
  docPass: (cond) => `${cond.label} सत्यापित है।`,
  docPending: (cond) => `${cond.label} अपलोड किया गया है और सत्यापन की प्रतीक्षा में है।`,
  docRejected: (cond) =>
    cond.reason
      ? `${cond.label} अस्वीकृत (${cond.reason})। कृपया पुनः अपलोड करें।`
      : `${cond.label} अस्वीकृत है या पुनः अपलोड आवश्यक है।`,
  docMissing: (cond) => `${cond.label} अभी तक अपलोड नहीं किया गया है।`,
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
