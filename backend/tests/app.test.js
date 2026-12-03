import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import {
  evaluate,
  hasStateRestriction,
  checkEligibility,
  checkRecommendationEligibility,
  PUBLISHED_SCHOLARSHIP_FILTER,
  ALMOST_ELIGIBLE_GAP_THRESHOLD,
} from "../services/eligibility.js";
import { buildExplanation, TEMPLATE_REVIEW_STATUS } from "../services/eligibilityExplanation.js";
import { hasCourseRestriction } from "../services/ruleEngine.js";
import { syncStudentEvaluations } from "../services/evaluations.js";
import { extractionQueue, getOcrLangs } from "../services/extraction.js";
import { normalizeConfidenceScore, normalizeDocumentConfidence } from "../utils/confidence.js";

import User from "../models/User.js";
import StudentProfile from "../models/StudentProfile.js";
import Scholarship from "../models/Scholarship.js";
import ProviderProfile from "../models/ProviderProfile.js";
import StudentEvaluation from "../models/StudentEvaluation.js";
import Notification from "../models/Notification.js";
import Application from "../models/Application.js";
import SavedScholarship from "../models/SavedScholarship.js";
import Document from "../models/Document.js";
import DocumentCorrection from "../models/DocumentCorrection.js";
import AuditLog from "../models/AuditLog.js";
import StudentQuestion from "../models/StudentQuestion.js";
import RecommendationEvent, { logRecommendationEvents } from "../models/RecommendationEvent.js";

import { providerScholarshipsController } from "../controllers/provider/providerScholarshipsController.js";
import { scholarshipController } from "../controllers/scholarships/scholarshipController.js";
import { studentScholarshipsController } from "../controllers/student/studentScholarshipsController.js";
import { studentDocumentsController } from "../controllers/student/studentDocumentsController.js";
import { studentApplicationsController } from "../controllers/student/studentApplicationsController.js";
import { generateAssistantAnswer, studentAssistantController } from "../controllers/student/studentAssistantController.js";
import { computeDocumentVerificationMetrics } from "../controllers/admin/adminAnalyticsController.js";
import { verifierQueueController } from "../controllers/verifier/verifierQueueController.js";
import { verifierReviewController } from "../controllers/verifier/verifierReviewController.js";
import recommendationRoutes, { rankEligibleScholarships } from "../routes/recommendationRoutes.js";

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe("eligibility", () => {
  it("hasStateRestriction treats empty and All India (case-insensitive) as unrestricted", () => {
    assert.equal(hasStateRestriction([]), false);
    assert.equal(hasStateRestriction(null), false);
    assert.equal(hasStateRestriction(["All India"]), false);
    assert.equal(hasStateRestriction(["all india"]), false);
    assert.equal(hasStateRestriction([" ALL INDIA "]), false);
    assert.equal(hasStateRestriction(["All"]), false);
    assert.equal(hasStateRestriction(["Karnataka", "Kerala"]), true);
  });

  it("All India scholarship allows students from any state in both ruleEngine and recommendation wrapper", () => {
    const scholarship = {
      title: "National Merit Scholarship",
      eligibleStates: ["All India"],
      eligibleCategories: ["General", "OBC"],
      educationLevels: ["undergraduate"],
      minMarksPercentage: 60,
      maxFamilyIncome: 250000,
      deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    };

    const student = {
      state: "Maharashtra",
      category: "OBC",
      level: "undergraduate",
      educationLevel: "undergraduate",
      marks: 82,
      marksPercentage: 82,
      income: 180000,
      annualFamilyIncome: 180000,
    };

    const evalRes = evaluate(scholarship, student);
    assert.equal(evalRes.eligible, true);
    assert.equal(evalRes.status, "eligible");
    assert.equal(
      evalRes.rulesChecked.some((r) => r.rule === "State residency"),
      false
    );

    const checkRes = checkEligibility(scholarship, student);
    assert.equal(checkRes.eligible, true);
    assert.equal(checkRes.matchScore, 100);

    const recRes = checkRecommendationEligibility(student, scholarship);
    assert.equal(recRes.status, "eligible");
    assert.equal(recRes.checks.some((c) => c.name === "State"), false);
  });

  it("State-restricted scholarship still rejects students from other states", () => {
    const scholarship = {
      eligibleStates: ["Karnataka"],
    };
    const student = { state: "Maharashtra" };

    const evalRes = evaluate(scholarship, student);
    assert.equal(evalRes.eligible, false);
    assert.equal(evalRes.rulesChecked[0].rule, "State residency");
    assert.equal(evalRes.rulesChecked[0].passed, false);

    const recRes = checkRecommendationEligibility(student, scholarship);
    assert.equal(recRes.status, "not_eligible");
  });

  it("StudentProfile.category defaults to null and detects missing category", async () => {
    const doc = new StudentProfile({
      userId: new mongoose.Types.ObjectId(),
    });
    assert.equal(doc.category, null);
    await doc.validate();

    const scholarship = { eligibleCategories: ["SC", "ST"] };
    const evalRes = evaluate(scholarship, doc.toObject());
    assert.equal(evalRes.eligible, false);
    assert.equal(evalRes.status, "incomplete");
    assert.equal(evalRes.rulesChecked[0].missing, true);

    const recRes = checkRecommendationEligibility(doc.toObject(), scholarship);
    assert.equal(recRes.status, "incomplete");
  });

  it("Scholarship supports eligibleCourses and ruleEngine enforces it", async () => {
    const sch = new Scholarship({
      title: "STEM Grant",
      provider: "TechOrg",
      eligibleCourses: ["B.Tech", "B.E."],
    });
    await sch.validate();
    assert.deepEqual(sch.eligibleCourses, ["B.Tech", "B.E."]);
    assert.equal(hasCourseRestriction(["All"]), false);
    assert.equal(hasCourseRestriction(["B.Tech"]), true);

    const passRes = evaluate(sch, { course: "b.tech" });
    assert.equal(passRes.eligible, true);

    const failRes = evaluate(sch, { course: "B.A." });
    assert.equal(failRes.eligible, false);
    assert.equal(failRes.rulesChecked[0].rule, "Course / stream");
    assert.equal(failRes.rulesChecked[0].passed, false);

    const missingRes = evaluate(sch, {});
    assert.equal(missingRes.status, "incomplete");
    assert.equal(missingRes.rulesChecked[0].missing, true);
  });

  it("evaluates requiredDocuments as conditions where only verified counts as pass", () => {
    const scholarship = {
      minMarksPercentage: 75,
      maxFamilyIncome: 200000,
      requiredDocuments: ["income_certificate"],
    };
    const profile = { marks: 80, income: 150000 };

    // Missing document -> incomplete
    const missingDocRes = evaluate(scholarship, profile, []);
    assert.equal(missingDocRes.status, "incomplete");
    assert.equal(missingDocRes.eligible, false);
    assert.equal(missingDocRes.conditions.length, 3);
    assert.equal(missingDocRes.conditions[2].kind, "document");
    assert.equal(missingDocRes.conditions[2].result, "missing");
    assert.equal(missingDocRes.documentsStatus.missingCount, 1);
    assert.equal(missingDocRes.missingItems[0].type, "document");
    assert.equal(missingDocRes.missingItems[0].key, "income_certificate");

    // Uploaded / extracted (pending) -> pending, still incomplete
    const pendingRes = evaluate(scholarship, profile, [{ type: "income_certificate", status: "extracted", version: 1 }]);
    assert.equal(pendingRes.status, "incomplete");
    assert.equal(pendingRes.conditions[2].result, "pending");

    // Rejected or reupload_requested -> rejected, still incomplete
    const rejectedRes = evaluate(scholarship, profile, [{ type: "income_certificate", status: "reupload_requested", version: 1 }]);
    assert.equal(rejectedRes.status, "incomplete");
    assert.equal(rejectedRes.conditions[2].result, "rejected");

    // Latest version verified -> eligible
    const verifiedRes = evaluate(scholarship, profile, [
      { type: "income_certificate", status: "rejected", version: 1 },
      { type: "income_certificate", status: "verified", version: 2 },
    ]);
    assert.equal(verifiedRes.status, "eligible");
    assert.equal(verifiedRes.eligible, true);
    assert.equal(verifiedRes.conditions[2].result, "pass");
    assert.equal(verifiedRes.documentsStatus.allVerified, true);
    assert.equal(verifiedRes.missingItems.length, 0);
  });

  it("enforces ALMOST_ELIGIBLE_GAP_THRESHOLD (10%) with nothing missing and no waiver text", () => {
    assert.equal(ALMOST_ELIGIBLE_GAP_THRESHOLD, 0.1);
    const scholarship = {
      minMarksPercentage: 75,
      maxFamilyIncome: 200000,
      requiredDocuments: ["marksheet"],
    };
    const verifiedDoc = [{ type: "marksheet", status: "verified" }];

    // 70% vs 75% (gap 5 <= 7.5 = 10% of 75) with verified doc -> almost_eligible
    const almostRes = evaluate(scholarship, { marks: 70, income: 150000 }, verifiedDoc);
    assert.equal(almostRes.status, "almost_eligible");
    assert.doesNotMatch(almostRes.summary, /waiver/i);

    // Same 1 failure + missing document -> NOT almost_eligible (not_eligible)
    const oneFailOneMissing = evaluate(scholarship, { marks: 70, income: 150000 }, []);
    assert.equal(oneFailOneMissing.status, "not_eligible");

    // Gap > 10% (60% vs 75%) -> not_eligible
    const farFail = evaluate(scholarship, { marks: 60, income: 150000 }, verifiedDoc);
    assert.equal(farFail.status, "not_eligible");
  });

  it("never invents default requiredDocuments and flags unconfigured scholarships as needs review", async () => {
    const emptyDocsEval = evaluate({ minMarksPercentage: 70 }, { marks: 80 }, []);
    assert.equal(emptyDocsEval.status, "eligible");
    assert.equal(emptyDocsEval.documentsStatus.requiredCount, 0);

    const origFindOne = ProviderProfile.findOne;
    const origCreate = Scholarship.create;
    ProviderProfile.findOne = () => ({ lean: async () => ({ organization: "Org" }) });
    Scholarship.create = async (payload) => {
      const doc = new Scholarship(payload);
      await doc.validate();
      return doc;
    };

    try {
      const res = makeRes();
      await providerScholarshipsController.createScholarship(
        { user: { _id: new mongoose.Types.ObjectId(), name: "Provider" }, body: { title: "No Docs Yet" } },
        res
      );
      assert.equal(res.statusCode, 201);
      assert.deepEqual(res.body.scholarship.requiredDocuments, []);
      assert.equal(res.body.scholarship.needsReview, true);
      assert.equal(res.body.scholarship.reviewFlag, "needs review");
    } finally {
      ProviderProfile.findOne = origFindOne;
      Scholarship.create = origCreate;
    }
  });
});

describe("eligibility explanation builder", () => {
  it("produces exact English plainLanguage sentence for example missing-certificate case and never invents clauses", () => {
    const scholarship = {
      minMarksPercentage: 75,
      maxFamilyIncome: 200000,
      requiredDocuments: ["certificate"],
    };
    const profile = { marks: 80, income: 150000 };
    const evalRes = evaluate(scholarship, profile, []);

    assert.equal(evalRes.status, "incomplete");
    const explanation = buildExplanation(evalRes, scholarship, "en");

    assert.equal(explanation.language, "en");
    assert.equal(explanation.generatedBy, "template");
    assert.equal(
      explanation.plainLanguage,
      "Your academic percentage and family income satisfy the scholarship requirements. However, your required certificate is missing. Upload the certificate to complete the eligibility assessment."
    );
    assert.equal(explanation.conditions.length, 3);
    assert.ok(explanation.conditions.every((c) => c.clause === null && c.officialText === "Official rule"));
    assert.deepEqual(explanation.nextSteps, [
      { type: "document", label: "certificate", page: "/documents" },
    ]);
  });

  it("uses confirmed ruleSources only, supports Telugu and Hindi with exact numbers, and flags human review", () => {
    assert.equal(TEMPLATE_REVIEW_STATUS.te, "needs human review");
    assert.equal(TEMPLATE_REVIEW_STATUS.hi, "needs human review");

    const scholarship = {
      minMarksPercentage: 75,
      maxFamilyIncome: 200000,
      requiredDocuments: ["marksheet"],
      ruleSources: [
        {
          rule: "marks",
          clause: "Clause 4(b)",
          officialText: "Applicant must score at least 75% in the qualifying examination.",
          confirmedBy: new mongoose.Types.ObjectId(),
          confirmedAt: new Date(),
        },
        {
          rule: "income",
          clause: "Clause 9(z)",
          officialText: "Unconfirmed suggestion should never appear.",
        },
      ],
    };
    const profile = { marks: 70, income: 150000 };
    const docs = [{ type: "marksheet", status: "verified" }];
    const evalRes = evaluate(scholarship, profile, docs);
    assert.equal(evalRes.status, "almost_eligible");

    for (const lang of ["en", "te", "hi"]) {
      const exp = buildExplanation(evalRes, scholarship, lang);
      assert.equal(exp.language, lang);
      assert.equal(exp.generatedBy, "template");
      assert.match(exp.plainLanguage, /75%/);
      assert.match(exp.plainLanguage, /70%/);
      assert.match(exp.plainLanguage, /5%/);

      const marksCond = exp.conditions.find((c) => /Academic marks/.test(c.label));
      const incomeCond = exp.conditions.find((c) => /Family income/.test(c.label));
      assert.equal(marksCond.clause, "Clause 4(b)");
      assert.equal(marksCond.officialText, "Applicant must score at least 75% in the qualifying examination.");
      assert.equal(incomeCond.clause, null);
      assert.equal(incomeCond.officialText, "Official rule");
    }
  });

  it("eligibility endpoint uses query lang or student preferredLanguage and adds explanation", async () => {
    const origSchFindOne = Scholarship.findOne;
    const origProfileFindOne = StudentProfile.findOne;
    const origDocFind = Document.find;

    const schId = new mongoose.Types.ObjectId();
    Scholarship.findOne = async () => ({
      toObject: () => ({
        _id: schId,
        title: "Language Check Grant",
        minMarksPercentage: 75,
        maxFamilyIncome: 200000,
        requiredDocuments: ["certificate"],
      }),
    });
    StudentProfile.findOne = () => ({
      lean: async () => ({ marks: 80, income: 150000, preferredLanguage: "te" }),
    });
    Document.find = () => ({ lean: async () => [] });

    try {
      const resTe = makeRes();
      await scholarshipController.checkEligibility(
        { params: { id: String(schId) }, userId: new mongoose.Types.ObjectId(), query: {} },
        resTe
      );
      assert.equal(resTe.statusCode, 200);
      assert.equal(resTe.body.explanation.language, "te");
      assert.equal(resTe.body.explanation.generatedBy, "template");

      const resHi = makeRes();
      await scholarshipController.checkEligibility(
        { params: { id: String(schId) }, userId: new mongoose.Types.ObjectId(), query: { lang: "hi" } },
        resHi
      );
      assert.equal(resHi.statusCode, 200);
      assert.equal(resHi.body.explanation.language, "hi");
      assert.match(resHi.body.explanation.plainLanguage, /हालांकि/);
    } finally {
      Scholarship.findOne = origSchFindOne;
      StudentProfile.findOne = origProfileFindOne;
      Document.find = origDocFind;
    }
  });
});

describe("provider scholarships", () => {
  it("Scholarship schema supports totalSlots and blank description", async () => {
    const s = new Scholarship({
      title: "Blank Fields Test",
      provider: "Test Org",
      totalSlots: 42,
      description: null,
    });
    await s.validate();
    assert.equal(s.totalSlots, 42);
    assert.equal(s.description, null);
    assert.equal(s.status, "draft");
  });

  it("providerScholarshipsController.createScholarship leaves blank fields unset and saves draft (never published)", async () => {
    const origFindOne = ProviderProfile.findOne;
    const origCreate = Scholarship.create;

    let createdDoc = null;
    ProviderProfile.findOne = () => ({ lean: async () => ({ organization: "Test Foundation" }) });
    Scholarship.create = async (payload) => {
      const doc = new Scholarship(payload);
      await doc.validate();
      createdDoc = doc.toObject();
      return doc;
    };

    try {
      const req = {
        user: { _id: new mongoose.Types.ObjectId(), name: "Provider User" },
        body: {
          title: "Minimal Provider Grant",
          totalSlots: 50,
        },
      };
      const res = makeRes();

      await providerScholarshipsController.createScholarship(req, res);

      assert.equal(res.statusCode, 201);
      assert.equal(res.body.ok, true);
      assert.equal(createdDoc.status, "draft");
      assert.equal(createdDoc.description, null);
      assert.equal(createdDoc.maxFamilyIncome, null);
      assert.equal(createdDoc.minMarksPercentage, null);
      assert.equal(createdDoc.amount, null);
      assert.equal(createdDoc.deadline, null);
      assert.equal(createdDoc.totalSlots, 50);
      assert.deepEqual(createdDoc.educationLevels, []);
      assert.deepEqual(createdDoc.eligibleStates, []);
      assert.deepEqual(createdDoc.eligibleCategories, []);
    } finally {
      ProviderProfile.findOne = origFindOne;
      Scholarship.create = origCreate;
    }
  });

  it("providerScholarshipsController.createScholarship sets status pending when submit=true and ignores status=published", async () => {
    const origFindOne = ProviderProfile.findOne;
    const origCreate = Scholarship.create;

    const statuses = [];
    ProviderProfile.findOne = () => ({ lean: async () => ({ organization: "Test Foundation" }) });
    Scholarship.create = async (payload) => {
      const doc = new Scholarship(payload);
      statuses.push(doc.status);
      return doc;
    };

    try {
      const baseUser = { _id: new mongoose.Types.ObjectId(), name: "Provider User" };

      const resSubmit = makeRes();
      await providerScholarshipsController.createScholarship(
        { user: baseUser, body: { title: "Submitted Program", submit: true } },
        resSubmit
      );
      assert.equal(resSubmit.statusCode, 201);

      const resForcePublish = makeRes();
      await providerScholarshipsController.createScholarship(
        { user: baseUser, body: { title: "Bypass Attempt", status: "published" } },
        resForcePublish
      );
      assert.equal(resForcePublish.statusCode, 201);

      assert.deepEqual(statuses, ["pending", "draft"]);
    } finally {
      ProviderProfile.findOne = origFindOne;
      Scholarship.create = origCreate;
    }
  });
});

describe("draft visibility", () => {
  it("PUBLISHED_SCHOLARSHIP_FILTER requires status=published and isActive !== false", () => {
    assert.deepEqual(PUBLISHED_SCHOLARSHIP_FILTER, {
      status: "published",
      isActive: { $ne: false },
    });
  });

  it("studentScholarshipsController.getScholarships queries using PUBLISHED_SCHOLARSHIP_FILTER", async () => {
    const origProfile = StudentProfile.findOne;
    const origApp = Application.find;
    const origSaved = SavedScholarship.find;
    const origDocFind = Document.find;
    const origSchFind = Scholarship.find;

    let capturedQuery = null;
    StudentProfile.findOne = () => ({ lean: async () => ({}) });
    Application.find = () => ({ lean: async () => [] });
    SavedScholarship.find = () => ({ lean: async () => [] });
    Document.find = () => ({ lean: async () => [] });
    Scholarship.find = (q) => {
      capturedQuery = q;
      return {
        sort: () => ({
          lean: async () => [],
        }),
      };
    };

    try {
      const res = makeRes();
      await studentScholarshipsController.getScholarships(
        { userId: new mongoose.Types.ObjectId(), query: {} },
        res
      );
      assert.deepEqual(capturedQuery, PUBLISHED_SCHOLARSHIP_FILTER);
      assert.equal(res.body.ok, true);
    } finally {
      StudentProfile.findOne = origProfile;
      Application.find = origApp;
      SavedScholarship.find = origSaved;
      Document.find = origDocFind;
      Scholarship.find = origSchFind;
    }
  });

  it("studentScholarshipsController.getScholarships returns real DB fields without hardcoded amount defaults", async () => {
    const origProfile = StudentProfile.findOne;
    const origApp = Application.find;
    const origSaved = SavedScholarship.find;
    const origDocFind = Document.find;
    const origSchFind = Scholarship.find;

    const schId = new mongoose.Types.ObjectId();
    const createdAt = new Date("2026-11-15T10:00:00.000Z");

    StudentProfile.findOne = () => ({ lean: async () => ({ marks: 85, income: 150000, state: "Karnataka", educationLevel: "undergraduate" }) });
    Application.find = () => ({ lean: async () => [] });
    SavedScholarship.find = () => ({ lean: async () => [] });
    Document.find = () => ({ lean: async () => [] });
    Scholarship.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: schId,
            title: "Open Research Award",
            provider: "Science Board",
            amount: null,
            amountPeriod: "year",
            educationLevels: ["undergraduate"],
            minMarksPercentage: 75,
            maxFamilyIncome: 300000,
            requiredDocuments: ["marksheet"],
            totalSlots: 25,
            createdAt,
          },
        ],
      }),
    });

    try {
      const res = makeRes();
      await studentScholarshipsController.getScholarships(
        { userId: new mongoose.Types.ObjectId(), query: {} },
        res
      );
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.scholarships.length, 1);
      const item = res.body.scholarships[0];
      assert.equal(item.rawAmount, null);
      assert.equal(item.amount, "-");
      assert.deepEqual(item.educationLevels, ["undergraduate"]);
      assert.equal(item.minMarksPercentage, 75);
      assert.equal(item.maxFamilyIncome, 300000);
      assert.deepEqual(item.requiredDocuments, ["marksheet"]);
      assert.equal(item.totalSlots, 25);
      assert.equal(item.createdAt.toISOString(), createdAt.toISOString());
    } finally {
      StudentProfile.findOne = origProfile;
      Application.find = origApp;
      SavedScholarship.find = origSaved;
      Document.find = origDocFind;
      Scholarship.find = origSchFind;
    }
  });

  it("syncStudentEvaluations only evaluates published/active scholarships and skips drafts", async () => {
    const origProfile = StudentProfile.findOne;
    const origSchFind = Scholarship.find;
    const origDocFind = Document.find;
    const origEvalFindOne = StudentEvaluation.findOne;
    const origEvalUpsert = StudentEvaluation.findOneAndUpdate;
    const origNotifCount = Notification.create;

    let capturedFilter = null;
    let evaluatedCount = 0;

    StudentProfile.findOne = async () => ({ state: "Karnataka" });
    Scholarship.find = async (filter) => {
      capturedFilter = filter;
      return [];
    };
    Document.find = async () => [];
    StudentEvaluation.findOne = async () => null;
    StudentEvaluation.findOneAndUpdate = async () => {
      evaluatedCount++;
    };

    try {
      await syncStudentEvaluations(new mongoose.Types.ObjectId());
      assert.deepEqual(capturedFilter, PUBLISHED_SCHOLARSHIP_FILTER);
      assert.equal(evaluatedCount, 0);
    } finally {
      StudentProfile.findOne = origProfile;
      Scholarship.find = origSchFind;
      Document.find = origDocFind;
      StudentEvaluation.findOne = origEvalFindOne;
      StudentEvaluation.findOneAndUpdate = origEvalUpsert;
      Notification.create = origNotifCount;
    }
  });
});

describe("document verification", () => {
  it("confirmExtraction saves confirmedValues and sets status to extracted (never verified)", async () => {
    const origFindOne = Document.findOne;
    const userId = new mongoose.Types.ObjectId();
    const docId = new mongoose.Types.ObjectId();

    let saved = false;
    const fakeDoc = {
      _id: docId,
      userId,
      status: "uploaded",
      extractedOriginal: { marks: 88 },
      confirmedValues: null,
      verifiedAt: null,
      history: [],
      async save() {
        saved = true;
        return this;
      },
    };

    Document.findOne = async () => fakeDoc;

    try {
      const req = {
        params: { id: String(docId) },
        userId: String(userId),
        body: { confirmedValues: { marks: 90 } },
      };
      const res = makeRes();

      await studentDocumentsController.confirmExtraction(req, res);

      assert.equal(saved, true);
      assert.equal(res.statusCode, 200);
      assert.notEqual(fakeDoc.status, "verified");
      assert.equal(fakeDoc.status, "extracted");
      assert.equal(fakeDoc.verifiedAt, null);
      assert.deepEqual(fakeDoc.confirmedValues, { marks: 90 });
    } finally {
      Document.findOne = origFindOne;
    }
  });

  it("uploadDocument calls extractionQueue.enqueue with documentId, buffer, mimeType, documentType, userId", async () => {
    const origCreate = Document.create;
    const origAuditCreate = AuditLog.create;
    const origEnqueue = extractionQueue.enqueue;

    const enqueuedJobs = [];
    const createdDocId = new mongoose.Types.ObjectId();
    let createdFilePath = null;

    AuditLog.create = async (d) => d;
    Document.create = async (payload) => {
      createdFilePath = payload.filePath;
      return {
        ...payload,
        _id: createdDocId,
        toObject() {
          return { ...payload, _id: createdDocId };
        },
      };
    };
    extractionQueue.enqueue = (job) => {
      enqueuedJobs.push(job);
    };

    const userId = new mongoose.Types.ObjectId();
    const sampleBuf = Buffer.alloc(2048, "a");

    try {
      const req = {
        userId: String(userId),
        body: { documentType: "marksheet" },
        files: {
          file: [
            {
              originalname: `sample_${path.basename(os.tmpdir())}.pdf`,
              mimetype: "application/pdf",
              size: sampleBuf.length,
              buffer: sampleBuf,
            },
          ],
        },
      };
      const res = makeRes();

      await studentDocumentsController.uploadDocument(req, res);

      assert.equal(res.statusCode, 201);
      assert.equal(enqueuedJobs.length, 1);
      const job = enqueuedJobs[0];
      assert.equal(job.documentId, createdDocId);
      assert.equal(Buffer.isBuffer(job.buffer), true);
      assert.equal(job.mimeType, "application/pdf");
      assert.equal(job.documentType, "marksheet");
      assert.equal(job.userId, String(userId));
    } finally {
      Document.create = origCreate;
      AuditLog.create = origAuditCreate;
      extractionQueue.enqueue = origEnqueue;
      if (createdFilePath && fs.existsSync(createdFilePath)) {
        fs.unlinkSync(createdFilePath);
      }
    }
  });

  it("Document schema accepts status 'under_review'", async () => {
    const doc = new Document({
      userId: new mongoose.Types.ObjectId(),
      type: "marksheet",
      status: "under_review",
    });
    await doc.validate();
    assert.equal(doc.status, "under_review");
  });

  it("studentDocumentsController.getDocuments omits url field", async () => {
    const origFind = Document.find;
    Document.find = () => ({
      select: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: new mongoose.Types.ObjectId(),
              type: "marksheet",
              originalName: "marks.pdf",
              status: "uploaded",
              url: "data:application/pdf;base64,AAA",
            },
          ],
        }),
      }),
    });

    try {
      const res = makeRes();
      await studentDocumentsController.getDocuments({ userId: new mongoose.Types.ObjectId() }, res);
      assert.equal(res.body.ok, true);
      assert.equal(res.body.documents[0].url, undefined);
    } finally {
      Document.find = origFind;
    }
  });

  it("documentRoutes.js does not store data URL base64 strings on upload", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "routes", "documentRoutes.js"), "utf8");
    assert.equal(src.includes('url: "data:"'), false);
    assert.equal(src.includes('.select("-url")'), true);
  });
});

describe("help bot", () => {
  it("generateAssistantAnswer uses real scholarship fields and reports unset fields as not specified by the provider", async () => {
    const origProfile = StudentProfile.findOne;
    const origDoc = Document.find;
    const origApp = Application.find;

    StudentProfile.findOne = () => ({ lean: async () => ({ income: 120000, marks: 80 }) });
    Document.find = () => ({ lean: async () => [] });
    Application.find = () => ({ populate: () => ({ lean: async () => [] }) });

    try {
      const emptyScholarship = {
        title: "Open Research Fellowship",
        provider: "DST",
        maxFamilyIncome: null,
        minMarksPercentage: null,
        requiredDocuments: [],
        amount: null,
      };

      const incomeRes = await generateAssistantAnswer("What is the income limit?", new mongoose.Types.ObjectId(), emptyScholarship);
      assert.match(incomeRes.answer, /not specified by the provider/);
      assert.doesNotMatch(incomeRes.answer, /Clause|2,50,000|₹50,000/);

      const marksRes = await generateAssistantAnswer("What are the minimum marks?", new mongoose.Types.ObjectId(), emptyScholarship);
      assert.match(marksRes.answer, /not specified by the provider/);
      assert.doesNotMatch(marksRes.answer, /Clause|75%/);

      const docsRes = await generateAssistantAnswer("Which documents are needed?", new mongoose.Types.ObjectId(), emptyScholarship);
      assert.match(docsRes.answer, /not specified by the provider/);

      const realScholarship = {
        title: "State Merit Award",
        provider: "Govt",
        maxFamilyIncome: 400000,
        minMarksPercentage: 65,
        requiredDocuments: ["marksheet"],
        amount: 30000,
        amountPeriod: "year",
      };
      const realIncomeRes = await generateAssistantAnswer("income limit?", new mongoose.Types.ObjectId(), realScholarship);
      assert.match(realIncomeRes.answer, /4,00,000/);
      assert.doesNotMatch(realIncomeRes.answer, /Clause/);
    } finally {
      StudentProfile.findOne = origProfile;
      Document.find = origDoc;
      Application.find = origApp;
    }
  });

  it("askQuestion response uses Scholarship AI Assistant branding without statutory documents wording", async () => {
    const origProfile = StudentProfile.findOne;
    const origDoc = Document.find;
    const origApp = Application.find;
    const origQCreate = StudentQuestion.create;

    StudentProfile.findOne = () => ({ lean: async () => null });
    Document.find = () => ({ lean: async () => [] });
    Application.find = () => ({ populate: () => ({ lean: async () => [] }) });
    StudentQuestion.create = async (d) => ({ _id: new mongoose.Types.ObjectId(), ...d });

    try {
      const res = makeRes();
      await studentAssistantController.askQuestion(
        { userId: new mongoose.Types.ObjectId(), params: {}, body: { question: "hello" } },
        res
      );
      assert.equal(res.statusCode, 200);
      assert.doesNotMatch(res.body.message, /retrieved from statutory documents/i);
      assert.match(res.body.answer, /Scholarship AI Assistant/);
    } finally {
      StudentProfile.findOne = origProfile;
      Document.find = origDoc;
      Application.find = origApp;
      StudentQuestion.create = origQCreate;
    }
  });

  it("generateAssistantAnswer lists eligible published scholarships, income limits, and required documents from DB", async () => {
    const origProfile = StudentProfile.findOne;
    const origDoc = Document.find;
    const origApp = Application.find;
    const origSchFind = Scholarship.find;

    StudentProfile.findOne = () => ({
      lean: async () => ({
        income: 180000,
        marks: 82,
        category: "OBC",
        state: "Karnataka",
        educationLevel: "Undergraduate",
      }),
    });
    Document.find = () => ({
      lean: async () => [
        { type: "Marksheet", status: "verified" },
        { type: "Income Certificate", status: "verified" },
      ],
    });
    Application.find = () => ({ populate: () => ({ lean: async () => [] }) });
    Scholarship.find = () => ({
      lean: async () => [
        {
          title: "Karnataka Merit Grant",
          maxFamilyIncome: 250000,
          minMarksPercentage: 75,
          eligibleStates: ["Karnataka"],
          eligibleCategories: ["OBC", "General"],
          educationLevels: ["Undergraduate"],
          requiredDocuments: ["Marksheet", "Income Certificate"],
          amount: 50000,
          amountPeriod: "year",
        },
      ],
    });

    try {
      const eligRes = await generateAssistantAnswer("Which scholarships am I eligible for?", new mongoose.Types.ObjectId());
      assert.match(eligRes.answer, /Karnataka Merit Grant/);
      assert.match(eligRes.answer, /50,000/);

      const incRes = await generateAssistantAnswer("What is the family income limit?", new mongoose.Types.ObjectId());
      assert.match(incRes.answer, /2,50,000/);
      assert.match(incRes.answer, /within limit/);

      const docRes = await generateAssistantAnswer("What documents are required for scholarship applications?", new mongoose.Types.ObjectId());
      assert.match(docRes.answer, /Marksheet, Income Certificate/);
      assert.match(docRes.answer, /\*\*2\*\* uploaded document\(s\), \*\*2\*\* verified/);
    } finally {
      StudentProfile.findOne = origProfile;
      Document.find = origDoc;
      Application.find = origApp;
      Scholarship.find = origSchFind;
    }
  });

  it("clearQuestions removes chat history for the authenticated student", async () => {
    const origDeleteMany = StudentQuestion.deleteMany;
    let capturedFilter = null;
    StudentQuestion.deleteMany = async (filter) => {
      capturedFilter = filter;
      return { deletedCount: 2 };
    };

    try {
      const userId = new mongoose.Types.ObjectId();
      const res = makeRes();
      await studentAssistantController.clearQuestions({ userId }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.ok, true);
      assert.deepEqual(capturedFilter, { userId: String(userId) });
    } finally {
      StudentQuestion.deleteMany = origDeleteMany;
    }
  });

  it("StudentAskAIPage does not use dangerouslySetInnerHTML", () => {
    const filePath = path.resolve(process.cwd(), "..", "frontend", "src", "portals", "student", "StudentAskAIPage.js");
    if (fs.existsSync(filePath)) {
      const src = fs.readFileSync(filePath, "utf8");
      assert.equal(src.includes("dangerouslySetInnerHTML"), false);
    }
  });
});

describe("analytics numbers", () => {
  it("computeDocumentVerificationMetrics returns documentApprovalRate and computes ocrAccuracy from DocumentCorrection (or null)", async () => {
    const origDocFind = Document.find;
    const origCorrCount = DocumentCorrection.countDocuments;

    try {
      Document.find = () => ({ select: () => ({ lean: async () => [] }) });
      const empty = await computeDocumentVerificationMetrics(0, 0);
      assert.equal(empty.documentApprovalRate, null);
      assert.equal(empty.ocrAccuracy, null);

      const docId = new mongoose.Types.ObjectId();
      Document.find = () => ({
        select: () => ({
          lean: async () => [{ _id: docId, extractedOriginal: { marks: 85, income: 120000, category: "OBC", state: "Karnataka" } }],
        }),
      });
      DocumentCorrection.countDocuments = async () => 1;

      const metrics = await computeDocumentVerificationMetrics(3, 1);
      assert.equal(metrics.documentApprovalRate, 75);
      assert.equal(metrics.ocrAccuracy, 75);
    } finally {
      Document.find = origDocFind;
      DocumentCorrection.countDocuments = origCorrCount;
    }
  });

  it("verifierQueueController.getQueue shows not extracted with no confidence and does not fall back to profile or 94/95", async () => {
    const origDocFind = Document.find;
    const origDocCount = Document.countDocuments;
    const origProfileFind = StudentProfile.find;
    const origAppFind = Application.find;

    const userId = new mongoose.Types.ObjectId();
    const docId = new mongoose.Types.ObjectId();

    Document.find = () => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => [
                  {
                    _id: docId,
                    userId: { _id: userId, name: "Student A" },
                    type: "income_certificate",
                    status: "uploaded",
                    createdAt: new Date(),
                  },
                ],
              }),
            }),
          }),
        }),
      }),
    });
    Document.countDocuments = async () => 1;
    StudentProfile.find = () => ({
      lean: async () => [{ userId, annualFamilyIncome: 999999, state: "Kerala" }],
    });
    Application.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [],
        }),
      }),
    });

    try {
      const res = makeRes();
      await verifierQueueController.getQueue({ query: {}, user: { _id: new mongoose.Types.ObjectId() } }, res);
      assert.equal(res.statusCode, 200);
      const queuedDoc = res.body.items[0].documents[0];
      assert.equal(queuedDoc.confidence, null);
      assert.equal(queuedDoc.extractedFields[0].value, "not extracted");
      assert.equal(queuedDoc.extractedFields[0].confidence, null);
      assert.equal(JSON.stringify(queuedDoc.extractedFields).includes("999"), false);
    } finally {
      Document.find = origDocFind;
      Document.countDocuments = origDocCount;
      StudentProfile.find = origProfileFind;
      Application.find = origAppFind;
    }
  });

  it("verifierReviewController.serveFile returns 404 when document file is missing instead of generating fake SVG", async () => {
    const origFindById = Document.findById;
    Document.findById = () => ({
      populate: async () => ({
        _id: new mongoose.Types.ObjectId(),
        userId: { _id: new mongoose.Types.ObjectId(), name: "Student A" },
        filePath: "/nonexistent/path/to/missing-file.pdf",
        type: "income_certificate",
        status: "pending",
      }),
    });

    try {
      const res = {
        ...makeRes(),
        sendFile() {
          throw new Error("should not send file");
        },
        send() {
          throw new Error("should not send SVG");
        },
      };
      await verifierReviewController.serveFile({ params: { id: "123" } }, res);
      assert.equal(res.statusCode, 404);
      assert.equal(res.body.code, "file_not_found");
      assert.match(res.body.message, /missing/i);
    } finally {
      Document.findById = origFindById;
    }
  });
});

describe("OCR confidence", () => {
  it("normalizeConfidenceScore converts 0-1 floats and preserves 0-100 numbers", () => {
    assert.equal(normalizeConfidenceScore(null), null);
    assert.equal(normalizeConfidenceScore(undefined), null);
    assert.equal(normalizeConfidenceScore(0.88), 88);
    assert.equal(normalizeConfidenceScore(0.7), 70);
    assert.equal(normalizeConfidenceScore(1), 100);
    assert.equal(normalizeConfidenceScore(94), 94);
    assert.equal(normalizeConfidenceScore(0), 0);
  });

  it("verifierQueueController.getQueue normalizes 0-1 confidence.overall and confidence.fields[k] to 0-100", async () => {
    const origDocFind = Document.find;
    const origDocCount = Document.countDocuments;
    const origProfileFind = StudentProfile.find;
    const origAppFind = Application.find;

    const userId = new mongoose.Types.ObjectId();
    const docId = new mongoose.Types.ObjectId();

    Document.find = () => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => [
                  {
                    _id: docId,
                    userId: { _id: userId, name: "Student B" },
                    type: "marksheet",
                    status: "extracted",
                    createdAt: new Date(),
                    extractedOriginal: { marks: 82, studentName: "Student B" },
                    confidence: { overall: 0.8, fields: { marks: 0.7, studentName: 0.9 } },
                  },
                ],
              }),
            }),
          }),
        }),
      }),
    });
    Document.countDocuments = async () => 1;
    StudentProfile.find = () => ({ lean: async () => [] });
    Application.find = () => ({ populate: () => ({ sort: () => ({ lean: async () => [] }) }) });

    try {
      const res = makeRes();
      await verifierQueueController.getQueue({ query: {}, user: { _id: new mongoose.Types.ObjectId() } }, res);
      assert.equal(res.statusCode, 200);
      const queuedDoc = res.body.items[0].documents[0];
      assert.equal(queuedDoc.confidence, 80);
      const marksField = queuedDoc.extractedFields.find((f) => f.label === "Marks");
      const nameField = queuedDoc.extractedFields.find((f) => f.label === "Student Name");
      assert.equal(marksField.confidence, 70);
      assert.equal(marksField.isLow, true);
      assert.equal(nameField.confidence, 90);
      assert.equal(nameField.isLow, false);
    } finally {
      Document.find = origDocFind;
      Document.countDocuments = origDocCount;
      StudentProfile.find = origProfileFind;
      Application.find = origAppFind;
    }
  });

  it("verifierReviewController.getDocumentDetail returns normalized 0-100 confidence and confidenceDetails", async () => {
    const origDocFindById = Document.findById;
    const origProfileFindOne = StudentProfile.findOne;
    const origCorrFind = DocumentCorrection.find;
    const origAppFindOne = Application.findOne;

    const userId = new mongoose.Types.ObjectId();
    const docId = new mongoose.Types.ObjectId();

    Document.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            lean: async () => ({
              _id: docId,
              userId: { _id: userId, name: "Student C" },
              type: "income_certificate",
              status: "extracted",
              extractedOriginal: { income: 120000 },
              confidence: { overall: 0.95, fields: { income: 0.95 } },
            }),
          }),
        }),
      }),
    });
    StudentProfile.findOne = () => ({ lean: async () => null });
    DocumentCorrection.find = () => ({ sort: () => ({ lean: async () => [] }) });
    Application.findOne = () => ({ populate: () => ({ lean: async () => null }) });

    try {
      const res = makeRes();
      await verifierReviewController.getDocumentDetail({ params: { id: String(docId) } }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.document.confidence, 95);
      assert.deepEqual(
        res.body.document.confidenceDetails,
        normalizeDocumentConfidence({ overall: 0.95, fields: { income: 0.95 } })
      );
    } finally {
      Document.findById = origDocFindById;
      StudentProfile.findOne = origProfileFindOne;
      DocumentCorrection.find = origCorrFind;
      Application.findOne = origAppFindOne;
    }
  });

  it("getOcrLangs defaults to eng+hin and honors OCR_LANGS env", () => {
    const prev = process.env.OCR_LANGS;
    delete process.env.OCR_LANGS;
    assert.equal(getOcrLangs(), "eng+hin");
    process.env.OCR_LANGS = "eng+tam";
    assert.equal(getOcrLangs(), "eng+tam");
    if (prev === undefined) delete process.env.OCR_LANGS;
    else process.env.OCR_LANGS = prev;
  });
});

describe("recommendations fallback", () => {
  it("rankEligibleScholarships falls back to deadline order when AI service is down", async () => {
    const sLater = {
      scholarship: {
        _id: new mongoose.Types.ObjectId(),
        title: "Later Deadline Grant",
        deadline: new Date("2027-08-01T00:00:00Z"),
      },
      eligibility: { status: "eligible", checks: [], reasons: [] },
    };
    const sSooner = {
      scholarship: {
        _id: new mongoose.Types.ObjectId(),
        title: "Sooner Deadline Grant",
        deadline: new Date("2027-02-01T00:00:00Z"),
      },
      eligibility: { status: "eligible", checks: [], reasons: [] },
    };
    const sNoDeadline = {
      scholarship: {
        _id: new mongoose.Types.ObjectId(),
        title: "Open Rolling Grant",
        deadline: null,
      },
      eligibility: { status: "eligible", checks: [], reasons: [] },
    };

    const result = await rankEligibleScholarships(
      { educationLevel: "undergraduate", state: "Karnataka" },
      [sLater, sNoDeadline, sSooner],
      {
        aiServiceUrl: "http://127.0.0.1:59999",
        fetchImpl: async () => {
          throw new Error("ECONNREFUSED");
        },
      }
    );

    assert.equal(result.fallbackUsed, true);
    assert.deepEqual(
      result.ranked.map((r) => r.scholarship.title),
      ["Sooner Deadline Grant", "Later Deadline Grant", "Open Rolling Grant"]
    );
    assert.equal(result.ranked[0].rankLabel, "fair");
    assert.equal(result.ranked[0].matchScore, null);
  });

  it("rankEligibleScholarships forwards X-Internal-Key, richer payload, and normalizes rankLabel/rankReasons", async () => {
    const id1 = new mongoose.Types.ObjectId();
    const id2 = new mongoose.Types.ObjectId();
    let seenHeader = null;
    let seenSignal = null;
    let seenPayload = null;

    const result = await rankEligibleScholarships(
      {
        educationLevel: "undergraduate",
        course: "B.Tech",
        interests: ["engineering", "ai"],
        income: 180000,
        marks: 86,
      },
      [
        {
          scholarship: {
            _id: id1,
            title: "Grant A",
            eligibleCategories: ["General"],
            minMarksPercentage: 60,
            maxFamilyIncome: 250000,
            amount: 40000,
            amountPeriod: "year",
            deadline: new Date("2027-05-01T00:00:00Z"),
          },
          eligibility: { status: "eligible" },
        },
        {
          scholarship: {
            _id: id2,
            title: "Grant B",
            eligibleCategories: ["OBC"],
            minMarksPercentage: 75,
            maxFamilyIncome: 300000,
            amount: 50000,
            amountPeriod: "year",
            deadline: new Date("2027-04-01T00:00:00Z"),
          },
          eligibility: { status: "eligible" },
        },
      ],
      {
        aiServiceUrl: "http://localhost:8000",
        aiServiceKey: "secret-key-123",
        fetchImpl: async (_url, opts) => {
          seenHeader = opts.headers["X-Internal-Key"];
          seenSignal = opts.signal;
          seenPayload = JSON.parse(opts.body);
          return {
            ok: true,
            async json() {
              return {
                recommendations: [
                  { id: String(id2), semanticScore: 92, rankLabel: "strong", rankReasons: ["Course aligns"] },
                  { id: String(id1), semanticScore: 65, rankLabel: "good", rankReasons: ["Open across India"] },
                ],
              };
            },
          };
        },
      }
    );

    assert.equal(seenHeader, "secret-key-123");
    assert.ok(seenSignal instanceof AbortSignal);
    assert.deepEqual(seenPayload.student.interests, ["engineering", "ai"]);
    assert.equal(seenPayload.student.annualFamilyIncome, 180000);
    assert.equal(seenPayload.student.marksPercentage, 86);
    assert.equal(seenPayload.scholarships[0].amount, 40000);
    assert.equal(seenPayload.scholarships[0].amountPeriod, "year");
    assert.equal(seenPayload.scholarships[0].minMarksPercentage, 60);
    assert.equal(seenPayload.scholarships[0].maxFamilyIncome, 250000);
    assert.deepEqual(seenPayload.scholarships[0].eligibleCategories, ["General"]);

    assert.equal(result.fallbackUsed, false);
    assert.equal(result.ranked[0].scholarship.title, "Grant B");
    assert.equal(result.ranked[0].matchScore, 92);
    assert.equal(result.ranked[0].rankLabel, "strong");
    assert.deepEqual(result.ranked[0].rankReasons, ["Course aligns"]);
  });

  it("GET /api/recommendations still returns 200 with deadline fallback when AI service is down", async () => {
    const origUserFindById = User.findById;
    const origProfileFindOne = StudentProfile.findOne;
    const origSchFind = Scholarship.find;
    const origDocFind = Document.find;
    const origAiUrl = process.env.AI_SERVICE_URL;
    const origJwtSecret = process.env.JWT_SECRET;

    const userId = new mongoose.Types.ObjectId();
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";
    process.env.AI_SERVICE_URL = "http://127.0.0.1:59998";
    const token = jwt.sign({ userId: String(userId) }, process.env.JWT_SECRET);

    User.findById = () => ({ select: async () => ({ _id: userId, role: "student" }) });
    Document.find = async () => [];
    StudentProfile.findOne = async () => ({
      userId,
      state: "Karnataka",
      level: "undergraduate",
      educationLevel: "undergraduate",
      category: "General",
      marks: 85,
      marksPercentage: 85,
      income: 150000,
      annualFamilyIncome: 150000,
    });
    Scholarship.find = async () => [
      {
        _id: new mongoose.Types.ObjectId(),
        title: "Later Deadline",
        provider: "Org A",
        status: "published",
        isActive: true,
        eligibleStates: ["All India"],
        deadline: new Date("2027-09-01T00:00:00Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        title: "Sooner Deadline",
        provider: "Org B",
        status: "published",
        isActive: true,
        eligibleStates: ["All India"],
        deadline: new Date("2027-02-01T00:00:00Z"),
      },
    ];

    try {
      const req = {
        method: "GET",
        url: "/",
        originalUrl: "/api/recommendations",
        headers: { authorization: `Bearer ${token}` },
        query: {},
        cookies: {},
      };
      const res = await new Promise((resolve, reject) => {
        const mockRes = {
          statusCode: 200,
          body: null,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            this.body = payload;
            resolve(this);
            return this;
          },
        };
        recommendationRoutes(req, mockRes, (err) => (err ? reject(err) : resolve(mockRes)));
      });

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.recommendations.length, 2);
      assert.equal(res.body.recommendations[0].title, "Sooner Deadline");
      assert.equal(res.body.recommendations[1].title, "Later Deadline");
      assert.equal(res.body.recommendations[0].rankLabel, "fair");
      assert.ok(Array.isArray(res.body.recommendations[0].rankReasons));
    } finally {
      User.findById = origUserFindById;
      StudentProfile.findOne = origProfileFindOne;
      Scholarship.find = origSchFind;
      Document.find = origDocFind;
      if (origAiUrl === undefined) delete process.env.AI_SERVICE_URL;
      else process.env.AI_SERVICE_URL = origAiUrl;
      if (origJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = origJwtSecret;
    }
  });
});

describe("recommendation events", () => {
  it("RecommendationEvent validates shown, saved, and applied event types", async () => {
    for (const event of ["shown", "saved", "applied"]) {
      const doc = new RecommendationEvent({
        userId: new mongoose.Types.ObjectId(),
        scholarshipId: new mongoose.Types.ObjectId(),
        event,
      });
      await doc.validate();
      assert.equal(doc.event, event);
    }

    const badDoc = new RecommendationEvent({
      userId: new mongoose.Types.ObjectId(),
      scholarshipId: new mongoose.Types.ObjectId(),
      event: "clicked",
    });
    await assert.rejects(() => badDoc.validate());
  });

  it("logRecommendationEvents records shown, saved, and applied events cleanly", async () => {
    const origInsertMany = RecommendationEvent.insertMany;
    const recorded = [];
    RecommendationEvent.insertMany = async (docs) => {
      recorded.push(...docs);
      return docs;
    };

    const userId = new mongoose.Types.ObjectId();
    const schId = new mongoose.Types.ObjectId();

    try {
      await logRecommendationEvents([
        { userId, scholarshipId: schId, event: "shown", rankScore: 88, rankLabel: "strong" },
        { userId, scholarshipId: schId, event: "invalid_ignored" },
      ]);
      assert.equal(recorded.length, 1);
      assert.equal(recorded[0].event, "shown");
      assert.equal(recorded[0].rankScore, 88);
    } finally {
      RecommendationEvent.insertMany = origInsertMany;
    }
  });

  it("saveScholarship logs 'saved' and submitApplication logs 'applied' RecommendationEvent", async () => {
    const origInsertMany = RecommendationEvent.insertMany;
    const origSchFindOne = Scholarship.findOne;
    const origSavedFindOne = SavedScholarship.findOne;
    const origSavedCreate = SavedScholarship.create;
    const origAppFindOne = Application.findOne;
    const origNotifCreate = Notification.create;
    const origAuditCreate = AuditLog.create;

    const events = [];
    RecommendationEvent.insertMany = async (docs) => {
      events.push(...docs);
      return docs;
    };
    Notification.create = async (d) => d;
    AuditLog.create = async (d) => d;

    const userId = new mongoose.Types.ObjectId();
    const schId = new mongoose.Types.ObjectId();
    const appId = new mongoose.Types.ObjectId();

    Scholarship.findOne = async () => ({ _id: schId, status: "published", isActive: true });
    SavedScholarship.findOne = async () => null;
    SavedScholarship.create = async (d) => d;
    Application.findOne = () => ({
      populate: async () => ({
        _id: appId,
        scholarshipId: { _id: schId, title: "Test Grant" },
        status: "draft",
        timeline: [],
        async save() {
          return this;
        },
      }),
    });

    try {
      const res1 = makeRes();
      await studentScholarshipsController.saveScholarship(
        { userId: String(userId), params: { id: String(schId) }, body: {} },
        res1
      );
      assert.equal(res1.statusCode, 201);

      const res2 = makeRes();
      await studentApplicationsController.submitApplication(
        { userId: String(userId), params: { id: String(appId) } },
        res2
      );
      assert.equal(res2.statusCode, 200);

      await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual(
        events.map((e) => e.event),
        ["saved", "applied"]
      );
    } finally {
      RecommendationEvent.insertMany = origInsertMany;
      Scholarship.findOne = origSchFindOne;
      SavedScholarship.findOne = origSavedFindOne;
      SavedScholarship.create = origSavedCreate;
      Application.findOne = origAppFindOne;
      Notification.create = origNotifCreate;
      AuditLog.create = origAuditCreate;
    }
  });
});
