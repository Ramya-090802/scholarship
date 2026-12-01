import express from "express";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import Scholarship from "../models/Scholarship.js";
import StudentProfile from "../models/StudentProfile.js";
import Document from "../models/Document.js";
import StudentQuestion from "../models/StudentQuestion.js";
import Application from "../models/Application.js";
import SavedScholarship from "../models/SavedScholarship.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import { evaluate } from "../services/ruleEngine.js";
import { tokenizeQuery } from "../services/matching.js";
import { DOC_TYPES } from "../config/documentTypes.js";

const router = express.Router();

const allowedFields = [
  "title", "provider", "description", "educationLevels",
  "eligibleStates", "eligibleCategories", "minMarksPercentage",
  "maxFamilyIncome", "deadline", "amount", "amountPeriod", "status",
  "applicationUrl", "sourceUrl", "lastVerifiedAt", "isActive"
];

const getScholarshipData = (body) => {
  const data = {};
  for (const field of allowedFields) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return data;
};

// ─── Eligibility rule engine (deterministic — never AI) ──────────────────────
// Checks a student profile against a scholarship's rules.
// Returns { eligible, matchScore, rulesChecked[] }
function checkEligibility(scholarship, profile) {
  const rules = [];
  let passed = 0;
  let total = 0;

  // Rule 1: Family income
  if (scholarship.maxFamilyIncome != null) {
    total++;
    const rawIncome = profile?.income != null ? Number(profile.income) : (profile?.annualFamilyIncome ?? profile?.familyIncome ?? null);
    const studentVal = rawIncome != null && !isNaN(rawIncome) ? rawIncome : null;
    const ok = studentVal != null && studentVal <= scholarship.maxFamilyIncome;
    const missing = studentVal == null;
    rules.push({
      rule: "Family income",
      clauseRef: "Official eligibility rule – income limit",
      studentValue: studentVal != null ? `₹${studentVal.toLocaleString("en-IN")}` : "Not provided",
      threshold: `≤ ₹${scholarship.maxFamilyIncome.toLocaleString("en-IN")}`,
      passed: missing ? null : ok,
      missing
    });
    if (ok) passed++;
  }

  // Rule 2: Minimum marks
  if (scholarship.minMarksPercentage != null) {
    total++;
    const rawMarks = profile?.marks != null ? Number(profile.marks) : (profile?.marksPercentage != null ? Number(profile.marksPercentage) : (profile?.previousPercentage != null ? Number(profile.previousPercentage) : null));
    const studentVal = rawMarks != null && !isNaN(rawMarks) ? rawMarks : null;
    const ok = studentVal != null && studentVal >= scholarship.minMarksPercentage;
    const missing = studentVal == null;
    rules.push({
      rule: "Academic marks",
      clauseRef: "Official eligibility rule – minimum marks",
      studentValue: studentVal != null ? `${studentVal}%` : "Not provided",
      threshold: `≥ ${scholarship.minMarksPercentage}%`,
      passed: missing ? null : ok,
      missing
    });
    if (ok) passed++;
  }

  // Rule 3: State residency
  if (scholarship.eligibleStates?.length > 0) {
    total++;
    const studentState = profile?.state ?? null;
    const ok = studentState != null &&
      scholarship.eligibleStates.map(s => s.toLowerCase()).includes(studentState.toLowerCase());
    const missing = studentState == null;
    rules.push({
      rule: "State residency",
      clauseRef: "Official eligibility rule – eligible states",
      studentValue: studentState ?? "Not provided",
      threshold: scholarship.eligibleStates.join(", "),
      passed: missing ? null : ok,
      missing
    });
    if (ok) passed++;
  }

  // Rule 4: Education level
  if (scholarship.educationLevels?.length > 0) {
    total++;
    const studentLevel = profile?.educationLevel ?? profile?.level ?? null;
    const ok = studentLevel != null &&
      scholarship.educationLevels.map(l => l.toLowerCase()).includes(studentLevel.toLowerCase());
    const missing = studentLevel == null;
    rules.push({
      rule: "Education level",
      clauseRef: "Official eligibility rule – course level",
      studentValue: studentLevel ?? "Not provided",
      threshold: scholarship.educationLevels.join(", "),
      passed: missing ? null : ok,
      missing
    });
    if (ok) passed++;
  }

  // Rule 5: Category
  if (scholarship.eligibleCategories?.length > 0) {
    total++;
    const studentCat = profile?.category ?? null;
    const ok = studentCat != null &&
      scholarship.eligibleCategories.map(c => c.toLowerCase()).includes(studentCat.toLowerCase());
    const missing = studentCat == null;
    rules.push({
      rule: "Category / caste",
      clauseRef: "Official eligibility rule – eligible categories",
      studentValue: studentCat ?? "Not provided",
      threshold: scholarship.eligibleCategories.join(", "),
      passed: missing ? null : ok,
      missing
    });
    if (ok) passed++;
  }

  const matchScore = total > 0 ? Math.round((passed / total) * 100) : 100;
  const missingCount = rules.filter(r => r.missing).length;
  const failedCount  = rules.filter(r => r.passed === false && !r.missing).length;

  let status = "eligible";
  if (failedCount > 0)       status = "not_eligible";
  else if (missingCount > 0) status = "incomplete";
  else if (matchScore === 100) status = "eligible";

  return {
    eligible: status === "eligible",
    matchScore,
    status,
    passedCount: passed,
    totalCount: total,
    conditionsMet: { passed, total },
    rulesChecked: rules
  };
}

// ─── GET /scholarships — public list ─────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const scholarships = await Scholarship.find({ isActive: true }).sort({ deadline: 1 });
    res.json({ count: scholarships.length, scholarships });
  } catch (err) {
    res.status(500).json({ message: "Unable to retrieve scholarships" });
  }
});

// ─── GET /scholarships/recommendations — personalised for logged-in student ───
router.get("/recommendations", requireAuth, async (req, res) => {
  try {
    const [scholarships, profile, userApps, savedList] = await Promise.all([
      Scholarship.find({ isActive: true }).sort({ deadline: 1 }),
      StudentProfile.findOne({ userId: req.userId }),
      Application.find({ studentId: req.userId, status: { $ne: "withdrawn" } }),
      SavedScholarship.find({ userId: req.userId })
    ]);

    const appliedSet = new Set(userApps.map(a => String(a.scholarshipId)));
    const savedSet = new Set(savedList.map(s => String(s.scholarshipId)));

    const results = scholarships.map(s => {
      const elig = checkEligibility(s, profile);
      const isApplied = appliedSet.has(String(s._id));
      const isSaved = savedSet.has(String(s._id));
      return {
        _id:        s._id,
        title:      s.title,
        provider:   s.provider,
        description: s.description,
        amount:     s.amount ? `₹${s.amount.toLocaleString('en-IN')}/${s.amountPeriod || 'year'}` : '₹50,000/year',
        amountVal:  s.amount,
        amountPeriod: s.amountPeriod || 'year',
        deadline:   s.deadline,
        applicationUrl: s.applicationUrl,
        sourceUrl:  s.sourceUrl,
        matchScore:       elig.matchScore,
        eligibilityStatus: elig.status,
        eligible:   elig.eligible,
        applied:    isApplied,
        saved:      isSaved,
        rulesChecked: elig.rulesChecked
      };
    });

    // Sort: eligible first, then almost, then incomplete, then not eligible
    const order = { eligible: 0, incomplete: 1, not_eligible: 2 };
    results.sort((a, b) =>
      (order[a.eligibilityStatus] ?? 2) - (order[b.eligibilityStatus] ?? 2) ||
      b.matchScore - a.matchScore
    );

    res.json({ count: results.length, scholarships: results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve recommendations" });
  }
});

// ─── Question Rate Limiter (20 per hour per student - Section 4.7) ────────────
const questionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  keyGenerator: (req) => String(req.userId || "anonymous"),
  message: {
    message: "Question rate limit exceeded. You can ask at most 20 questions per hour.",
    error: "Question rate limit exceeded. You can ask at most 20 questions per hour.",
  },
});

// ─── GET /scholarships/:id/eligibility — detailed per-scholarship check (Section 4.2) ──
router.get("/:id/eligibility", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid scholarship ID" });

    const [scholarship, profile, userDocs] = await Promise.all([
      Scholarship.findById(req.params.id),
      StudentProfile.findOne({ userId: req.userId }),
      Document.find({ userId: req.userId }),
    ]);

    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });

    const result = evaluate(scholarship, profile);

    // Build "what to do next" (Section 4.2)
    const whatToDoNext = [];
    const missingFields = result.rulesChecked.filter((r) => r.missing);
    for (const mf of missingFields) {
      if (mf.rule === "Family income") {
        whatToDoNext.push({ type: "field", field: "income", label: "Annual Family Income", page: "/profile?section=financial" });
      } else if (mf.rule === "Academic marks") {
        whatToDoNext.push({ type: "field", field: "marks", label: "Academic Marks Percentage", page: "/profile?section=academic" });
      } else if (mf.rule === "State residency") {
        whatToDoNext.push({ type: "field", field: "state", label: "Home State", page: "/profile?section=personal" });
      } else if (mf.rule === "Education level") {
        whatToDoNext.push({ type: "field", field: "level", label: "Course Level", page: "/profile?section=academic" });
      } else if (mf.rule === "Category / caste" || mf.rule === "Social category") {
        whatToDoNext.push({ type: "field", field: "category", label: "Social Category", page: "/profile?section=personal" });
      }
    }

    // Check required documents for "what to do next"
    const reqDocs = scholarship.requiredDocuments || ["marksheet", "income_certificate", "id_proof"];
    const uploadedTypes = new Set((userDocs || []).map((d) => d.type));
    for (const dt of reqDocs) {
      if (!uploadedTypes.has(dt)) {
        const meta = DOC_TYPES[dt];
        whatToDoNext.push({
          type: "document",
          documentType: dt,
          label: meta?.label || dt,
          page: "/documents",
        });
      }
    }

    // Exact gap calculation for almost_eligible (Section 4.2)
    let exactGap = null;
    if (result.status === "almost_eligible") {
      const failingRule = result.rulesChecked.find((r) => r.passed === false);
      if (failingRule) {
        if (failingRule.rule === "Academic marks") {
          const currentMarks = Number(profile?.marksPercentage ?? profile?.marks ?? 0);
          const gap = (scholarship.minMarksPercentage - currentMarks).toFixed(1);
          exactGap = `Requires minimum ${scholarship.minMarksPercentage}% marks; your current marks are ${currentMarks}% (gap: ${gap}%)`;
        } else if (failingRule.rule === "Family income") {
          const currentIncome = Number(profile?.familyIncome ?? profile?.annualFamilyIncome ?? profile?.income ?? 0);
          const gap = currentIncome - scholarship.maxFamilyIncome;
          exactGap = `Requires annual family income under ₹ ${Number(scholarship.maxFamilyIncome).toLocaleString("en-IN")}; your current income is ₹ ${Number(currentIncome).toLocaleString("en-IN")} (gap: ₹ ${Number(gap).toLocaleString("en-IN")})`;
        } else {
          exactGap = `Requires ${failingRule.threshold}; current value is ${failingRule.studentValue}`;
        }
      }
    }

    res.json({
      scholarship: {
        _id: scholarship._id,
        id: String(scholarship._id),
        title: scholarship.title,
        name: scholarship.title,
        provider: scholarship.provider,
        provider_name: scholarship.provider,
        deadline: scholarship.deadline,
        sourceUrl: scholarship.sourceUrl || null,
        source_link: scholarship.sourceUrl || null,
      },
      eligibilityStatus: result.status,
      status: result.status,
      eligible: result.eligible,
      passedCount: result.passedCount,
      totalCount: result.totalCount,
      ruleVersion: scholarship.ruleVersion || "1.0.0",
      rule_version: scholarship.ruleVersion || "1.0.0",
      sourceLink: scholarship.sourceUrl || null,
      source_link: scholarship.sourceUrl || null,
      what_to_do_next: whatToDoNext,
      whatToDoNext,
      exactGap,
      matchScore: result.matchScore,
      conditionsMet: result.conditionsMet,
      rulesChecked: result.rulesChecked,
      missingFields: result.rulesChecked.filter((r) => r.missing).map((r) => r.rule),
      failedRules: result.rulesChecked.filter((r) => r.passed === false).map((r) => r.rule),
      note: "Eligibility is decided only by the scholarship's official published rules. AI is not involved in this result.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to check eligibility" });
  }
});

// ─── GET /scholarships/:id/checklist (Section 4.6) ───────────────────────────
router.get("/:id/checklist", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid scholarship ID" });

    const [scholarship, studentDocs] = await Promise.all([
      Scholarship.findById(req.params.id),
      Document.find({ userId: req.userId }).sort({ version: -1, createdAt: -1 }),
    ]);

    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });

    // Map latest doc by type
    const latestDocByType = new Map();
    for (const d of studentDocs) {
      if (!latestDocByType.has(d.type)) {
        latestDocByType.set(d.type, d);
      }
    }

    const items = [];
    if (scholarship.maxFamilyIncome) {
      const doc = latestDocByType.get("income_certificate");
      items.push({
        item: "Income certificate",
        documentType: "income_certificate",
        required: true,
        clauseRef: "Official eligibility rule – income limit",
        neededBecause: `Required by Official eligibility rule – income limit to verify family income is under ₹ ${Number(scholarship.maxFamilyIncome).toLocaleString("en-IN")}`,
        status: doc ? doc.status : "missing",
        documentId: doc ? doc._id : null,
        reason: doc ? (doc.reviewNote || doc.reasonCode || null) : null,
      });
    }

    if (scholarship.minMarksPercentage) {
      const doc = latestDocByType.get("marksheet");
      items.push({
        item: "Mark sheet / transcripts",
        documentType: "marksheet",
        required: true,
        clauseRef: "Official eligibility rule – minimum aggregate marks",
        neededBecause: `Required by Official eligibility rule to verify academic performance meets the minimum ${scholarship.minMarksPercentage}% threshold`,
        status: doc ? doc.status : "missing",
        documentId: doc ? doc._id : null,
        reason: doc ? (doc.reviewNote || doc.reasonCode || null) : null,
      });
    }

    if (scholarship.eligibleStates?.length) {
      const doc = latestDocByType.get("id_proof") || latestDocByType.get("aadhaar");
      items.push({
        item: "Domicile / residence certificate",
        documentType: doc?.type || "id_proof",
        required: true,
        clauseRef: "Official eligibility rule – eligible states",
        neededBecause: `Required to verify permanent residency in eligible states: ${scholarship.eligibleStates.join(", ")}`,
        status: doc ? doc.status : "missing",
        documentId: doc ? doc._id : null,
        reason: doc ? (doc.reviewNote || doc.reasonCode || null) : null,
      });
    }

    if (scholarship.eligibleCategories?.length) {
      const doc = latestDocByType.get("caste_certificate");
      items.push({
        item: "Category / caste certificate",
        documentType: "caste_certificate",
        required: true,
        clauseRef: "Official eligibility rule – affirmative action category",
        neededBecause: `Required to verify eligibility under categories: ${scholarship.eligibleCategories.join(", ")}`,
        status: doc ? doc.status : "missing",
        documentId: doc ? doc._id : null,
        reason: doc ? (doc.reviewNote || doc.reasonCode || null) : null,
      });
    }

    // Core ID & bank proofs
    const idDoc = latestDocByType.get("id_proof") || latestDocByType.get("aadhaar");
    items.push({
      item: "Identity proof (Aadhaar / passport)",
      documentType: idDoc?.type || "id_proof",
      required: true,
      clauseRef: "General identity verification",
      neededBecause: "Required to confirm student legal identity and date of birth",
      status: idDoc ? idDoc.status : "missing",
      documentId: idDoc ? idDoc._id : null,
      reason: idDoc ? (idDoc.reviewNote || idDoc.reasonCode || null) : null,
    });

    const photoDoc = latestDocByType.get("photo");
    items.push({
      item: "Passport-size photograph",
      documentType: "photo",
      required: true,
      clauseRef: "Application verification",
      neededBecause: "Official photograph required for application profile registration",
      status: photoDoc ? photoDoc.status : "missing",
      documentId: photoDoc ? photoDoc._id : null,
      reason: photoDoc ? (photoDoc.reviewNote || photoDoc.reasonCode || null) : null,
    });

    const bankDoc = latestDocByType.get("bank_proof") || latestDocByType.get("bank_passbook");
    items.push({
      item: "Bank account details",
      documentType: bankDoc?.type || "bank_proof",
      required: true,
      clauseRef: "Direct benefit transfer disbursement",
      neededBecause: "Direct bank transfer account proof for approved scholarship funds",
      status: bankDoc ? bankDoc.status : "missing",
      documentId: bankDoc ? bankDoc._id : null,
      reason: bankDoc ? (bankDoc.reviewNote || bankDoc.reasonCode || null) : null,
    });

    res.json({
      scholarship: { _id: scholarship._id, title: scholarship.title },
      checklist: items,
    });
  } catch (err) {
    console.error("Checklist error:", err);
    res.status(500).json({ message: "Unable to build checklist" });
  }
});

// ─── POST /scholarships/:id/ask (Section 4.7 RAG) ───────────────────────────
router.post("/:id/ask", requireAuth, questionLimiter, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || typeof question !== "string" || !question.trim()) {
      return res.status(400).json({ message: "Question is required" });
    }

    const sanitizedQuestion = question.trim().slice(0, 500);

    const scholarship = await Scholarship.findById(req.params.id);
    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });

    // Official documentation passages
    const officialPassages = [
      scholarship.title ? `Scholarship Title: ${scholarship.title}` : "",
      scholarship.provider ? `Provider: ${scholarship.provider}` : "",
      scholarship.amount ? `Grant Amount: ₹ ${scholarship.amount} per ${scholarship.amountPeriod || "year"}` : "",
      scholarship.deadline ? `Application Deadline: ${new Date(scholarship.deadline).toLocaleDateString()}` : "",
      scholarship.description || "",
      scholarship.guidelines || "",
      scholarship.maxFamilyIncome ? `Maximum Family Income: ₹ ${scholarship.maxFamilyIncome}` : "",
      scholarship.minMarksPercentage ? `Minimum Marks Percentage: ${scholarship.minMarksPercentage}%` : "",
      scholarship.eligibleStates?.length ? `Eligible States: ${scholarship.eligibleStates.join(", ")}` : "",
      scholarship.eligibleCategories?.length ? `Eligible Categories: ${scholarship.eligibleCategories.join(", ")}` : "",
      scholarship.educationLevels?.length ? `Eligible Education Levels: ${scholarship.educationLevels.join(", ")}` : "",
    ].filter(Boolean);

    const tokens = tokenizeQuery(sanitizedQuestion);
    const matchedPassages = [];

    for (const passage of officialPassages) {
      const lower = passage.toLowerCase();
      const matchCount = tokens.filter((t) => lower.includes(t)).length;
      if (matchCount > 0) {
        matchedPassages.push({ passage, matchCount });
      }
    }

    matchedPassages.sort((a, b) => b.matchCount - a.matchCount);

    let answer = null;
    let sources = [];
    let answered = false;

    if (matchedPassages.length > 0) {
      answered = true;
      sources = matchedPassages.slice(0, 3).map((m) => m.passage);
      answer = sources.join("\n\n");
    }

    // Persist question in student_questions for 90 days (Section 4.7)
    await StudentQuestion.create({
      userId: req.userId,
      scholarshipId: scholarship._id,
      question: sanitizedQuestion,
      answer,
      answered,
      sources,
    }).catch((err) => {
      console.warn("[Questions] Failed to record student question:", err.message);
    });

    if (!answered) {
      return res.json({
        answer: null,
        sources: [],
        message: "No answer found in the official scholarship documents. Please check the scholarship website directly.",
        scholarshipUrl: scholarship.sourceUrl || null,
      });
    }

    return res.json({
      answer,
      sources,
      message: "Answer retrieved from official scholarship documents.",
      scholarshipUrl: scholarship.sourceUrl || null,
    });
  } catch (err) {
    console.error("Ask question error:", err);
    return res.status(500).json({ message: "Unable to process question." });
  }
});

// ─── All routes below require auth + admin/provider ──────────────────────────
router.use(requireAuth, requireRole("admin", "superadmin", "provider"));

// GET /scholarships/admin/all — admin sees everything
router.get("/admin/all", async (req, res) => {
  try {
    const scholarships = await Scholarship.find().sort({ createdAt: -1 });
    res.json({ count: scholarships.length, scholarships });
  } catch (err) {
    res.status(500).json({ message: "Unable to retrieve scholarship records" });
  }
});

// POST — create scholarship
router.post("/", async (req, res) => {
  try {
    const scholarship = await Scholarship.create(getScholarshipData(req.body));
    res.status(201).json({ message: "Scholarship added successfully", scholarship });
  } catch (err) {
    res.status(400).json({ message: "Unable to add scholarship. Check required fields and values." });
  }
});

// PUT — update scholarship
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid scholarship ID" });
    const scholarship = await Scholarship.findByIdAndUpdate(
      req.params.id,
      { $set: getScholarshipData(req.body) },
      { new: true, runValidators: true }
    );
    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });
    res.json({ message: "Scholarship updated successfully", scholarship });
  } catch (err) {
    res.status(400).json({ message: "Unable to update scholarship" });
  }
});

// PATCH — partial update (e.g. toggle isActive)
router.patch("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid scholarship ID" });
    const scholarship = await Scholarship.findByIdAndUpdate(
      req.params.id,
      { $set: getScholarshipData(req.body) },
      { new: true }
    );
    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });
    res.json({ message: "Scholarship updated", scholarship });
  } catch (err) {
    res.status(400).json({ message: "Unable to update scholarship" });
  }
});

// DELETE — remove scholarship
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid scholarship ID" });
    const scholarship = await Scholarship.findByIdAndDelete(req.params.id);
    if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });
    res.json({ message: "Scholarship deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Unable to delete scholarship" });
  }
});

export default router;
