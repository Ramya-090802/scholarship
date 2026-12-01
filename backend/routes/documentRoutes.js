
import express from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import { createWorker } from "tesseract.js";
import StudentProfile from "../models/StudentProfile.js";
import Document from "../models/Document.js";
import ProfileFieldSource from "../models/ProfileFieldSource.js";
import ProfileHistory from "../models/ProfileHistory.js";
import Consent from "../models/Consent.js";
import { requireAuth } from "../middleware/auth.js";
import { invalidateStudentCache } from "./studentRoutes.js";
import { recordAudit } from "../services/audit.js";
import { formatError } from "../utils/pagination.js";
import { sanitizeString } from "../utils/validation.js";
import { DOC_TYPES, formatDocumentStatus } from "../config/documentTypes.js";
import {
  validateMagicBytes,
  scanFileForMalware,
  generateSafeFilename,
  ensureUploadsDirectory,
} from "../utils/fileValidation.js";
import { extractionQueue } from "../services/extraction.js";

const router = express.Router();

// Ensure local uploads directory exists
const uploadsDir = fs.existsSync(path.resolve(process.cwd(), "backend"))
  ? path.resolve(process.cwd(), "backend", "uploads", "documents")
  : path.resolve(process.cwd(), "uploads", "documents");
ensureUploadsDirectory(uploadsDir);

// Multer upload middleware accepting single file under 'file' or 'document'
const handleDocUpload = (req, res, next) => {
  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  }).fields([
    { name: "file", maxCount: 1 },
    { name: "document", maxCount: 1 },
  ]);

  uploadMiddleware(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json(formatError("File exceeds maximum allowed size of 5 MB (5120 KB). Please ensure file size is between 1 KB and 5 MB.", "file_too_large"));
      }
      return res.status(400).json(formatError(err.message, "upload_error"));
    }
    if (req.files) {
      if (req.files.file && req.files.file[0]) {
        req.file = req.files.file[0];
      } else if (req.files.document && req.files.document[0]) {
        req.file = req.files.document[0];
      }
    }
    next();
  });
};

// Keep files in memory for OCR endpoint.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB maximum
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png"];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Only JPG, JPEG and PNG images are allowed."));
    }

    cb(null, true);
  }
});

router.use(requireAuth);

// ── GET /api/documents ───────────────────────────────────────────────────────
// Returns list of documents for authenticated student
router.get("/", async (req, res) => {
  try {
    console.log(`[Document GET] Fetching documents for userId=${req.userId}`);
    const allDocs = await Document.find({ userId: req.userId }).sort({ version: -1, createdAt: -1 });

    const formatted = allDocs.map((doc) => {
      const obj = doc.toObject();
      obj.name = obj.originalName || obj.name;
      obj.uploadedAt = obj.createdAt || obj.uploadedAt;
      obj.statusMeta = formatDocumentStatus(doc.status, doc);
      return obj;
    });

    console.log(`[Document GET] Found ${formatted.length} documents for userId=${req.userId}`);
    return res.json({ ok: true, documents: formatted, total: formatted.length });
  } catch (err) {
    console.error("[Document GET Error]:", err);
    return res.status(500).json(formatError("Failed to fetch documents.", "fetch_failed"));
  }
});

// ── Document Upload Processor ────────────────────────────────────────────────
async function processDocumentUpload(req, res) {
  try {
    console.log(
      `[Document Upload Request] Received from userId=${req.userId}, file=${
        req.file ? req.file.originalname : "NONE"
      }, size=${req.file ? req.file.size : 0}, bodyType=${req.body.type || req.body.documentType}`
    );

    // 1. Consent check: reject if document_processing consent was withdrawn
    const docConsent = await Consent.findOne({
      userId: req.userId,
      purpose: "document_processing",
    }).sort({ createdAt: -1 });

    if (docConsent && docConsent.granted === false) {
      console.warn(`[Document Upload] Blocked: consent withdrawn for userId=${req.userId}`);
      return res.status(403).json(
        formatError(
          "Document processing consent has been withdrawn. Please grant consent in your profile before uploading documents.",
          "consent_withdrawn"
        )
      );
    }

    // 2. Storage & rate limits (20 per hour, 50 total)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const uploadsLastHour = await Document.countDocuments({
      userId: req.userId,
      createdAt: { $gte: oneHourAgo },
    });
    if (uploadsLastHour >= 20) {
      return res.status(429).json(
        formatError("Upload rate limit exceeded. You can upload at most 20 documents per hour.", "rate_limit_exceeded")
      );
    }

    const totalDocs = await Document.countDocuments({ userId: req.userId });
    if (totalDocs >= 50) {
      return res.status(400).json(
        formatError("Maximum storage limit of 50 documents reached. Please delete old unneeded documents.", "limit_exceeded")
      );
    }

    // 3. File existence and type validation
    if (!req.file) {
      return res.status(400).json(formatError("Please select a document file to upload (PDF, JPG, or PNG).", "file_required"));
    }

    // Resolve document type (with filename auto-detection and safe fallback to 'other')
    let docType = req.body.type || req.body.documentType;
    if (!docType || !DOC_TYPES[docType]) {
      const fname = (req.file.originalname || "").toLowerCase();
      if (fname.includes("10th") || fname.includes("class10") || fname.includes("class_10")) {
        docType = "marksheet_10";
      } else if (fname.includes("12th") || fname.includes("class12") || fname.includes("class_12")) {
        docType = "marksheet_12";
      } else if (fname.includes("marksheet") || fname.includes("grade") || fname.includes("transcript") || fname.includes("marks")) {
        docType = "marksheet";
      } else if (fname.includes("income") || fname.includes("salary") || fname.includes("itr") || fname.includes("revenue")) {
        docType = "income_certificate";
      } else if (fname.includes("caste") || fname.includes("community")) {
        docType = "caste_certificate";
      } else if (fname.includes("aadhaar") || fname.includes("aadhar")) {
        docType = "aadhaar";
      } else if (fname.includes("bonafide") || fname.includes("bona_fide")) {
        docType = "bonafide";
      } else if (fname.includes("bank") || fname.includes("passbook") || fname.includes("cheque")) {
        docType = "bank_proof";
      } else if (fname.includes("college") || fname.includes("student_id") || fname.includes("college_id")) {
        docType = "college_id";
      } else if (fname.includes("id") || fname.includes("pan") || fname.includes("passport") || fname.includes("voter")) {
        docType = "id_proof";
      } else {
        docType = "other";
      }
    }

    // 4. Magic-byte signature inspection (PDF, JPG, PNG)
    const validation = validateMagicBytes(req.file.buffer, req.file.originalname);
    if (!validation.valid) {
      return res.status(400).json(formatError(validation.error, validation.code));
    }

    // 5. Malware scan hook
    const scanResult = await scanFileForMalware(req.file.buffer, req.file.originalname);
    if (!scanResult.clean) {
      const failedDoc = await Document.create({
        userId: req.userId,
        type: docType,
        originalName: req.file.originalname,
        mimeType: validation.mimeType,
        size: req.file.size,
        status: "scan_failed",
        scanStatus: "scan_failed",
        reviewNote: scanResult.reason || "Malware scan failed.",
      });

      await recordAudit({
        actorId: req.userId,
        action: "document.malware_blocked",
        targetType: "Document",
        targetId: failedDoc._id.toString(),
        details: { reason: scanResult.reason, filename: req.file.originalname },
        ip: req.ip,
      }).catch(() => {});

      return res.status(400).json(
        formatError("Security scan failed: file was quarantined due to detected malicious signature.", "scan_failed")
      );
    }

    // 6. Versioning: look for existing latest version of this type
    const latestExisting = await Document.findOne({
      userId: req.userId,
      type: docType,
    }).sort({ version: -1, createdAt: -1 });

    const version = latestExisting ? (latestExisting.version || 1) + 1 : 1;
    const replacesDocumentId = latestExisting ? latestExisting._id : null;

    // 7. Safe disk storage
    const safeName = generateSafeFilename(validation.extension);
    const savedFilePath = path.join(uploadsDir, safeName);
    fs.writeFileSync(savedFilePath, req.file.buffer);

    // 8. Document record creation in database
    const newDoc = await Document.create({
      userId: req.userId,
      type: docType,
      version,
      replacesDocumentId,
      originalName: req.file.originalname,
      mimeType: validation.mimeType,
      size: req.file.size,
      filePath: savedFilePath,
      status: "uploaded",
      scanStatus: "clean",
      url: "data:" + validation.mimeType + ";base64," + req.file.buffer.toString("base64"),
    });

    console.log(
      `[Document DB Save Success] Saved document ID=${newDoc._id}, userId=${req.userId}, type=${docType}, originalName="${req.file.originalname}", size=${req.file.size}`
    );

    await recordAudit({
      actorId: req.userId,
      action: "document.upload",
      targetType: "Document",
      targetId: newDoc._id.toString(),
      details: { type: docType, version, size: req.file.size, filename: req.file.originalname },
      ip: req.ip,
    }).catch(() => {});

    // 9. Enqueue background extraction if supported
    if (extractionQueue && typeof extractionQueue.enqueue === "function") {
      extractionQueue.enqueue({
        documentId: newDoc._id,
        buffer: req.file.buffer,
        mimeType: validation.mimeType,
        documentType: docType,
        userId: req.userId,
      });
    }

    invalidateStudentCache(req.userId);

    const docObj = newDoc.toObject();
    docObj.name = docObj.originalName;
    docObj.uploadedAt = docObj.createdAt;
    docObj.statusMeta = formatDocumentStatus(newDoc.status, newDoc);

    console.log(`[Document Upload Response] 201 Created sent for document ID=${newDoc._id}`);
    return res.status(201).json({
      ok: true,
      message: "Document uploaded successfully.",
      document: docObj,
    });
  } catch (err) {
    console.error("[Document Upload Error]:", err);
    return res.status(500).json(formatError("Failed to upload document.", "upload_failed"));
  }
}

// ── POST /api/documents and /api/documents/upload ────────────────────────────
router.post("/", handleDocUpload, processDocumentUpload);
router.post("/upload", handleDocUpload, processDocumentUpload);

// Extract likely values from OCR text.
// These are suggestions for student review, not verified facts.
function extractDetails(text, documentType) {
  const result = {
    documentType,
    studentName: null,
    marksPercentage: null,
    annualFamilyIncome: null,
    certificateNumber: null
  };

  // Possible student name
  const nameMatch = text.match(
    /(?:student name|name of student|candidate name)\s*[:\-]?\s*([A-Za-z .]{3,60})/i
  );

  if (nameMatch) {
    result.studentName = nameMatch[1].trim();
  }

  // Possible marks percentage, e.g. "Percentage: 85%"
  const percentageMatch = text.match(
    /(?:percentage|aggregate|marks percentage)\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?)\s*%/i
  );

  if (percentageMatch) {
    const value = Number(percentageMatch[1]);

    if (value >= 0 && value <= 100) {
      result.marksPercentage = value;
    }
  }

  // Possible income, e.g. "Annual Family Income: 150000"
  const incomeMatch = text.match(
    /(?:annual family income|family income|yearly income|annual income)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+)/i
  );

  if (incomeMatch) {
    const value = Number(incomeMatch[1].replace(/,/g, ""));

    if (Number.isSafeInteger(value) && value >= 0) {
      result.annualFamilyIncome = value;
    }
  }

  // Possible certificate number
  const certificateMatch = text.match(
    /(?:certificate no|certificate number|serial no|registration no)\s*[:\-]?\s*([A-Z0-9/-]{4,30})/i
  );

  if (certificateMatch) {
    result.certificateNumber = certificateMatch[1].trim();
  }

  // Only return fields relevant to the selected document type.
  if (documentType === "marksheet") {
    result.annualFamilyIncome = null;
  }

  if (documentType === "income_certificate") {
    result.marksPercentage = null;
  }

  return result;
}

// POST /api/documents/ocr
router.post("/ocr", upload.single("document"), async (req, res) => {
  let worker;

  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please upload a JPG or PNG document."
      });
    }

    const { documentType } = req.body;

    if (!["marksheet", "income_certificate"].includes(documentType)) {
      return res.status(400).json({
        message: "Select marksheet or income_certificate."
      });
    }

    worker = await createWorker("eng");

    const { data } = await worker.recognize(req.file.buffer);
    const extractedText = data.text || "";

    if (!extractedText.trim()) {
      return res.status(422).json({
        message: "No readable text found. Try a clearer image."
      });
    }

    const extractedDetails = extractDetails(
      extractedText,
      documentType
    );

    return res.status(200).json({
      message: "OCR completed. Review the extracted details before saving.",
      confidence: Number(data.confidence.toFixed(2)),
      extractedDetails,
      reviewRequired: true
    });
  } catch (error) {
    console.error("OCR error:", error.message);

    return res.status(500).json({
      message: "Document processing failed. Please try another image."
    });
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
});

// POST /api/documents/save-reviewed
// Save only values the authenticated student has reviewed and submitted.
router.post("/save-reviewed", async (req, res) => {
  try {
    const { marksPercentage, annualFamilyIncome } = req.body;

    const updates = {};

    if (marksPercentage !== undefined && marksPercentage !== null) {
      const marks = Number(marksPercentage);

      if (!Number.isFinite(marks) || marks < 0 || marks > 100) {
        return res.status(400).json({
          message: "Marks percentage must be between 0 and 100."
        });
      }

      updates.marksPercentage = marks;
    }

    if (annualFamilyIncome !== undefined && annualFamilyIncome !== null) {
      const income = Number(annualFamilyIncome);

      if (!Number.isSafeInteger(income) || income < 0) {
        return res.status(400).json({
          message: "Enter a valid annual family income."
        });
      }

      updates.annualFamilyIncome = income;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No reviewed information was provided."
      });
    }

    const profile = await StudentProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!profile) {
      return res.status(404).json({
        message: "Student profile not found. Create your profile first."
      });
    }

    invalidateStudentCache(req.userId);

    return res.status(200).json({
      message: "Reviewed information saved to your student profile.",
      profile
    });
  } catch (error) {
    console.error("Save reviewed details error:", error.message);

    return res.status(500).json({
      message: "Could not save the reviewed information."
    });
  }
});

// In-memory rate limiting for verifier document file views (max 200 per hour)
const verifierViewCounts = new Map();

// ── GET /api/documents/:id/file ───────────────────────────────────────────
// Secure access to document file
router.get("/:id/file", async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json(formatError("Document not found.", "document_not_found"));
    }

    const userId = req.user._id ? req.user._id.toString() : String(req.userId || "");
    const isOwner = String(doc.userId) === userId;
    const isAdmin = ["admin", "superadmin"].includes(req.user.role);
    const now = new Date();
    const isClaimedByVerifier =
      req.user.role === "verifier" &&
      doc.assignedTo &&
      String(doc.assignedTo) === userId &&
      doc.claimExpiresAt &&
      new Date(doc.claimExpiresAt) > now;

    if (!isOwner && !isAdmin && !isClaimedByVerifier) {
      return res.status(403).json(
        formatError(
          "Access denied. Verifiers may only view files of documents they currently have claimed.",
          "access_denied"
        )
      );
    }

    // Rate limiting for verifiers: max 200 views per hour
    if (req.user.role === "verifier") {
      let record = verifierViewCounts.get(userId) || { count: 0, resetAt: Date.now() + 60 * 60 * 1000 };
      if (Date.now() > record.resetAt) {
        record = { count: 0, resetAt: Date.now() + 60 * 60 * 1000 };
      }
      record.count++;
      verifierViewCounts.set(userId, record);

      if (record.count > 200) {
        return res.status(429).json(
          formatError("Hourly file view limit exceeded (max 200 views/hour).", "rate_limit_exceeded")
        );
      }
    }

    // Audit log
    await recordAudit({
      actorId: req.user._id,
      action: "document.file_read",
      targetType: "Document",
      targetId: String(doc._id),
      details: { role: req.user.role },
      ip: req.ip,
    });

    const safeFilename = `document_${doc._id}_${sanitizeString(doc.originalName || "file")}`.replace(/[^a-zA-Z0-9._-]/g, "_");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `inline; filename="${safeFilename}"`);

    // If file buffer or storage path exists, stream/send it; otherwise serve inline placeholder representation
    if (doc.filePath && fs.existsSync(doc.filePath)) {
      res.setHeader("Content-Type", doc.mimeType || "application/octet-stream");
      return fs.createReadStream(doc.filePath).pipe(res);
    }

    if (doc.url && doc.url.startsWith("data:")) {
      const parts = doc.url.split(",");
      const buf = Buffer.from(parts[1], "base64");
      res.setHeader("Content-Type", doc.mimeType || "image/jpeg");
      return res.send(buf);
    }

    // Default placeholder for mock/seeded documents
    const placeholderSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
        <rect width="600" height="400" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
        <text x="300" y="180" font-family="sans-serif" font-size="20" font-weight="bold" fill="#1e293b" text-anchor="middle">Official Document Verification Preview</text>
        <text x="300" y="220" font-family="sans-serif" font-size="14" fill="#64748b" text-anchor="middle">Type: ${doc.type} | ID: ${doc._id}</text>
        <text x="300" y="250" font-family="sans-serif" font-size="12" fill="#94a3b8" text-anchor="middle">Name: ${doc.originalName || "Document Upload"}</text>
      </svg>`
    );
    res.setHeader("Content-Type", "image/svg+xml");
    return res.send(placeholderSvg);
  } catch (error) {
    console.error("View document file error:", error);
    res.status(500).json(formatError("Failed to retrieve document file.", "file_fetch_failed"));
  }
});

// GET /api/documents/types
router.get("/types", (req, res) => {
  const types = Object.values(DOC_TYPES).map((t) => ({
    key: t.key,
    type: t.key,
    label: t.label,
    category: t.category,
    conditional: t.conditional,
    onlyIfScholarshipAsks: t.conditional,
    acceptedFormats: t.acceptedFormats,
    acceptedExtensions: t.acceptedExtensions,
    extractionSupported: t.extractionSupported,
    targetFields: t.targetFields,
    description: t.description,
  }));
  return res.json({ ok: true, types });
});

// POST /api/documents/:id/confirm
router.post("/:id/confirm", async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) {
      return res.status(404).json(formatError("Document not found.", "not_found"));
    }

    const confirmedInput = req.body.confirmedValues || req.body;
    const allowedFields = [
      "marks",
      "cgpa",
      "income",
      "category",
      "state",
      "institution",
      "course",
      "dateOfBirth",
      "marks10",
      "marks12",
      "previousPercentage",
    ];

    const confirmed = {};
    for (const f of allowedFields) {
      if (confirmedInput[f] !== undefined && confirmedInput[f] !== null && confirmedInput[f] !== "") {
        confirmed[f] = confirmedInput[f];
      }
    }

    if (Object.keys(confirmed).length === 0) {
      return res.status(400).json(formatError("No valid fields provided for confirmation.", "empty_confirmation"));
    }

    // Keep extractedOriginal unchanged! (Section 3.4)
    doc.confirmedValues = confirmed;
    doc.status = "pending";
    await doc.save();

    const profile = await StudentProfile.findOne({ userId: req.userId });
    if (profile) {
      const isManual = doc.status === "needs_manual_entry";
      const source = isManual ? "manual" : "extracted";

      for (const [field, newVal] of Object.entries(confirmed)) {
        const oldVal = profile[field];
        if (oldVal !== newVal) {
          await ProfileHistory.create({
            userId: req.userId,
            field,
            oldValue: oldVal !== undefined ? String(oldVal) : null,
            newValue: String(newVal),
            source,
          });
        }

        profile[field] = newVal;

        await ProfileFieldSource.findOneAndUpdate(
          { userId: req.userId, field },
          {
            $set: {
              source,
              documentId: doc._id,
              verified: false,
              updatedAt: new Date(),
            },
          },
          { upsert: true, returnDocument: "after" }
        );
      }
      await profile.save();
    }

    await recordAudit({
      actorId: req.userId,
      action: "document.confirm",
      targetType: "Document",
      targetId: doc._id.toString(),
      details: { confirmedFields: Object.keys(confirmed) },
      ip: req.ip,
    }).catch(() => {});

    invalidateStudentCache(req.userId);

    const docObj = doc.toObject();
    docObj.statusMeta = formatDocumentStatus(doc.status, doc);

    return res.json({
      ok: true,
      message: "Values confirmed and applied to profile. Note: values entered by hand or extracted remain unverified until reviewed and approved by a verifier.",
      verified: false,
      unverifiedWarning: true,
      confirmedValues: doc.confirmedValues,
      document: docObj,
    });
  } catch (err) {
    console.error("Confirm document error:", err);
    return res.status(500).json(formatError("Failed to confirm document values.", "confirm_failed"));
  }
});

// GET /api/documents/:id/history
router.get("/:id/history", async (req, res) => {
  try {
    const currentDoc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!currentDoc) {
      return res.status(404).json(formatError("Document not found.", "not_found"));
    }

    const historyDocs = await Document.find({
      userId: req.userId,
      type: currentDoc.type,
    }).sort({ version: -1, createdAt: -1 });

    const formattedHistory = historyDocs.map((d) => {
      const obj = d.toObject();
      obj.statusMeta = formatDocumentStatus(d.status, d);
      return obj;
    });

    return res.json({
      ok: true,
      current: {
        ...currentDoc.toObject(),
        statusMeta: formatDocumentStatus(currentDoc.status, currentDoc),
      },
      history: formattedHistory,
      totalVersions: formattedHistory.length,
    });
  } catch (err) {
    console.error("Get document history error:", err);
    return res.status(500).json(formatError("Failed to fetch document history.", "fetch_failed"));
  }
});

// DELETE /api/documents/:id
router.delete("/:id", async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) {
      return res.status(404).json(formatError("Document not found.", "not_found"));
    }

    if (doc.status === "verified") {
      return res.status(400).json(
        formatError(
          "Verified documents cannot be deleted. You may upload a new version to replace it.",
          "verified_document_immutable"
        )
      );
    }

    if (doc.filePath && fs.existsSync(doc.filePath)) {
      try {
        fs.unlinkSync(doc.filePath);
      } catch (unlinkErr) {
        console.warn("[Document Delete] Could not unlink file:", unlinkErr.message);
      }
    }

    await Document.findByIdAndDelete(doc._id);

    await recordAudit({
      actorId: req.userId,
      action: "document.delete",
      targetType: "Document",
      targetId: doc._id.toString(),
      details: { type: doc.type, version: doc.version },
      ip: req.ip,
    }).catch(() => {});

    invalidateStudentCache(req.userId);

    return res.json({
      ok: true,
      message: "Document deleted successfully.",
    });
  } catch (err) {
    console.error("Delete document error:", err);
    return res.status(500).json(formatError("Failed to delete document.", "delete_failed"));
  }
});

export default router;
