/**
 * Profile service for student profiles: validation, age calculation, completion metrics & source tracking.
 */

import { z } from "zod";
import {
  PROFILE_SECTIONS,
  BASE_REQUIRED_DOCUMENTS,
  CONDITIONAL_DOCUMENTS,
  INDIAN_STATES_AND_UTS,
  VALID_LEVELS,
  VALID_GENDERS,
  VALID_CATEGORIES,
  CONDITIONAL_CASTE_CATEGORIES,
} from "../config/profileSections.js";
import Document from "../models/Document.js";

/**
 * Normalizes text: trims and collapses whitespace
 */
export function normalizeText(str) {
  if (typeof str !== "string") return str;
  return str.trim().replace(/\s+/g, " ");
}

/**
 * Server-side derived age computation from dateOfBirth in configured timezone
 * @param {Date|string} dob
 * @param {string} [timeZone]
 * @returns {number|null}
 */
export function calculateAgeFromDob(dob, timeZone = "Asia/Kolkata") {
  if (!dob) return null;
  const birthDate = new Date(dob);
  if (isNaN(birthDate.getTime())) return null;

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

    const [todayY, todayM, todayD] = formatter.format(new Date()).split("-").map(Number);
    const [bYear, bMonth, bDay] = formatter.format(birthDate).split("-").map(Number);

    let age = todayY - bYear;
    if (todayM < bMonth || (todayM === bMonth && todayD < bDay)) {
      age--;
    }
    return Math.max(0, age);
  } catch (err) {
    const diffMs = Date.now() - birthDate.getTime();
    return Math.max(0, Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000)));
  }
}

// ─── Zod Schemas for Sectional Updates ────────────────────────────────────────

export const PersonalSectionSchema = z.object({
  dateOfBirth: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateOfBirth must be YYYY-MM-DD"), z.date()]).optional().nullable(),
  gender: z.enum(VALID_GENDERS, {
    errorMap: () => ({ message: `gender must be one of: ${VALID_GENDERS.join(", ")}` }),
  }).optional(),
  category: z.enum(VALID_CATEGORIES, {
    errorMap: () => ({ message: `category must be one of: ${VALID_CATEGORIES.join(", ")}` }),
  }).optional(),
  state: z.string().optional().refine(
    (val) => !val || INDIAN_STATES_AND_UTS.some((s) => s.toLowerCase() === val.trim().toLowerCase()),
    { message: "state must be a valid Indian state or Union Territory." }
  ),
  district: z.string().max(100).optional().nullable(),
  pincode: z.string().regex(/^\d{6}$/, "pincode must be a 6-digit number").optional().nullable().or(z.literal("")),
  address: z.string().max(500).optional().nullable(),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "mobile must be a valid 10-digit Indian phone number").optional().nullable().or(z.literal("")),
  disability: z.boolean().optional(),
  interests: z.array(z.string().max(50)).optional(),
});

export const AcademicSectionSchema = z.object({
  level: z.enum(VALID_LEVELS, {
    errorMap: () => ({ message: `level must be one of: ${VALID_LEVELS.join(", ")}` }),
  }).optional(),
  course: z.string().min(2, "course must be at least 2 characters").max(150).optional(),
  institution: z.string().min(2, "institution must be at least 2 characters").max(200).optional(),
  currentYear: z.number().int().min(1).max(10).optional().nullable(),
  marks: z.number().min(0).max(100, "marks percentage must be between 0 and 100").optional().nullable(),
  cgpa: z.number().min(0).max(10, "cgpa must be between 0 and 10").optional().nullable(),
  marks10: z.number().min(0).max(100).optional().nullable(),
  marks12: z.number().min(0).max(100).optional().nullable(),
  previousQualification: z.string().max(150).optional().nullable(),
  previousPercentage: z.number().min(0).max(100).optional().nullable(),
  entranceExam: z.string().max(150).optional().nullable(),
});

export const FinancialSectionSchema = z.object({
  income: z.number().min(0, "annual income cannot be negative").optional().nullable(),
  incomeCertificateAvailable: z.boolean().optional(),
  guardianOccupation: z.string().max(150).optional().nullable(),
  familyMembers: z.number().int().min(1).max(30).optional().nullable(),
});

/**
 * Validates and normalizes sectional profile input
 */
export function validateSection(section, data) {
  let schema;
  if (section === "personal") schema = PersonalSectionSchema;
  else if (section === "academic") schema = AcademicSectionSchema;
  else if (section === "financial") schema = FinancialSectionSchema;
  else throw new Error(`Invalid profile section: ${section}`);

  const parsed = schema.parse(data);

  // Normalize all strings
  const cleaned = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === "string") {
      cleaned[k] = normalizeText(v);
    } else {
      cleaned[k] = v;
    }
  }

  // Canonical state spelling
  if (cleaned.state) {
    const match = INDIAN_STATES_AND_UTS.find(
      (s) => s.toLowerCase() === cleaned.state.toLowerCase()
    );
    if (match) cleaned.state = match;
  }

  return cleaned;
}

/**
 * Helper to check if a value is non-empty / non-blank
 */
function isFilled(val) {
  if (val === null || val === undefined || val === "") return false;
  if (val === "prefer_not_to_say" || val === "Prefer not to say") return false;
  if (Array.isArray(val)) return val.length > 0;
  return true;
}

/**
 * Compute completion score, section breakdown, and missing actionable items
 * @param {object} profile
 * @param {string|ObjectId} userId
 * @param {Array} [preloadedDocs]
 * @returns {Promise<object>}
 */
export async function calculateCompletion(profile, userId, preloadedDocs = null) {
  const missing = [];

  // Section fields to evaluate
  // Personal: 10 fields (dateOfBirth, gender, category, state, district, pincode, address, mobile, disability, interests)
  const personalFields = [
    { key: "dateOfBirth", label: "Date of birth", required: true },
    { key: "gender", label: "Gender", required: true },
    { key: "category", label: "Social category", required: true },
    { key: "state", label: "Home state", required: true },
    { key: "district", label: "District", required: false },
    { key: "pincode", label: "Pincode", required: false },
    { key: "address", label: "Address", required: false },
    { key: "mobile", label: "Phone number", required: false },
    { key: "disability", label: "Person with Disability (PwD)", required: false },
    { key: "interests", label: "Areas of interest", required: false },
  ];

  // Academic: 8 fields (level, course, institution, currentYear, marks, cgpa, marks10, marks12)
  const academicFields = [
    { key: "level", label: "Course level", required: true, alias: "educationLevel" },
    { key: "course", label: "Course / Degree", required: true },
    { key: "institution", label: "Institution / College", required: true },
    { key: "currentYear", label: "Current academic year", required: true, alias: "yearOfStudy" },
    { key: "marks", label: "Current marks / percentage", required: true, alias: "marksPercentage" },
    { key: "cgpa", label: "CGPA", required: false },
    { key: "marks10", label: "10th marks percentage", required: false },
    { key: "marks12", label: "12th marks percentage", required: false },
  ];

  // Financial: 4 fields (income, incomeCertificateAvailable, guardianOccupation, familyMembers)
  const financialFields = [
    { key: "income", label: "Annual family income", required: true, alias: "annualFamilyIncome" },
    { key: "incomeCertificateAvailable", label: "Income certificate status", required: false },
    { key: "guardianOccupation", label: "Parent / Guardian occupation", required: false },
    { key: "familyMembers", label: "Number of family members", required: false },
  ];

  // Evaluate Personal section
  let personalDone = 0;
  let personalReqDone = 0;
  for (const f of personalFields) {
    let val = profile ? profile[f.key] : null;
    if (f.key === "disability" && profile) {
      val = profile.disability !== undefined ? true : null;
    }
    const filled = isFilled(val);
    if (filled) {
      personalDone++;
      if (f.required) personalReqDone++;
    } else if (f.required) {
      missing.push({ type: "field", key: f.key, label: f.label, section: "personal" });
    }
  }

  // Evaluate Academic section
  let academicDone = 0;
  let academicReqDone = 0;
  for (const f of academicFields) {
    let val = profile ? profile[f.key] : null;
    if (!isFilled(val) && f.alias && profile) {
      val = profile[f.alias];
    }
    const filled = isFilled(val);
    if (filled) {
      academicDone++;
      if (f.required) academicReqDone++;
    } else if (f.required) {
      missing.push({ type: "field", key: f.key, label: f.label, section: "academic" });
    }
  }

  // Evaluate Financial section
  let financialDone = 0;
  let financialReqDone = 0;
  for (const f of financialFields) {
    let val = profile ? profile[f.key] : null;
    if (!isFilled(val) && f.alias && profile) {
      val = profile[f.alias];
    }
    if (f.key === "incomeCertificateAvailable" && profile) {
      val = profile.incomeCertificateAvailable !== undefined ? true : null;
    }
    const filled = isFilled(val);
    if (filled) {
      financialDone++;
      if (f.required) financialReqDone++;
    } else if (f.required) {
      missing.push({ type: "field", key: f.key, label: f.label, section: "financial" });
    }
  }

  // Evaluate Documents section
  const category = (profile?.category || "").trim();
  const requiredDocs = [...BASE_REQUIRED_DOCUMENTS];
  if (CONDITIONAL_CASTE_CATEGORIES.includes(category)) {
    for (const condDoc of CONDITIONAL_DOCUMENTS) {
      if (condDoc.conditionCategories.includes(category)) {
        requiredDocs.push(condDoc);
      }
    }
  }

  let docs = preloadedDocs;
  if (!docs && userId) {
    docs = await Document.find({ $or: [{ userId }, { studentId: userId }] }).sort({ createdAt: -1 });
  }
  docs = docs || [];

  let docsDone = 0;
  for (const docItem of requiredDocs) {
    const latest = docs.find((d) => d.type === docItem.key);
    const isDocDone =
      latest != null &&
      latest.status !== "rejected" &&
      latest.status !== "reupload_requested" &&
      latest.status !== "consent_withdrawn";

    if (isDocDone) {
      docsDone++;
    } else {
      missing.push({
        type: "document",
        key: docItem.key,
        label: docItem.label,
        page: docItem.page,
      });
    }
  }

  const breakdown = {
    personal: {
      done: personalDone,
      total: personalFields.length, // 10
      filled: personalDone,
      requiredDone: personalReqDone,
      requiredTotal: personalFields.filter((f) => f.required).length, // 4
    },
    academic: {
      done: academicDone,
      total: academicFields.length, // 8
      filled: academicDone,
      requiredDone: academicReqDone,
      requiredTotal: academicFields.filter((f) => f.required).length, // 5
    },
    financial: {
      done: financialDone,
      total: financialFields.length, // 4
      filled: financialDone,
      requiredDone: financialReqDone,
      requiredTotal: financialFields.filter((f) => f.required).length, // 1
    },
    documents: {
      done: docsDone,
      total: requiredDocs.length, // 3 or 4
      filled: docsDone,
      requiredDone: docsDone,
      requiredTotal: requiredDocs.length,
    },
  };

  // Dynamic Overall Profile Completion Percentage (weighted across sections: Personal 25%, Academic 25%, Financial 25%, Documents 25%)
  const personalScore = breakdown.personal.total > 0 ? (breakdown.personal.done / breakdown.personal.total) * 25 : 0;
  const academicScore = breakdown.academic.total > 0 ? (breakdown.academic.done / breakdown.academic.total) * 25 : 0;
  const financialScore = breakdown.financial.total > 0 ? (breakdown.financial.done / breakdown.financial.total) * 25 : 0;
  const docsScore = breakdown.documents.total > 0 ? (breakdown.documents.done / breakdown.documents.total) * 25 : 0;

  const completion = Math.min(100, Math.round(personalScore + academicScore + financialScore + docsScore));

  return {
    completion,
    percentage: completion,
    completionPercentage: completion,
    breakdown,
    sections: breakdown,
    missing,
  };
}

export default {
  normalizeText,
  calculateAgeFromDob,
  validateSection,
  calculateCompletion,
  PersonalSectionSchema,
  AcademicSectionSchema,
  FinancialSectionSchema,
};
