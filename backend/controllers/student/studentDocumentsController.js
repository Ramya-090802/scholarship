import fs from "fs";
import path from "path";
import multer from "multer";
import Document from "../../models/Document.js";
import StudentProfile from "../../models/StudentProfile.js";
import ProfileFieldSource from "../../models/ProfileFieldSource.js";
import ProfileHistory from "../../models/ProfileHistory.js";
import Consent from "../../models/Consent.js";
import { recordAudit } from "../../services/audit.js";
import { DOC_TYPES, formatDocumentStatus } from "../../config/documentTypes.js";
import {
  validateMagicBytes,
  scanFileForMalware,
  generateSafeFilename,
  ensureUploadsDirectory,
} from "../../utils/fileValidation.js";
import { extractionQueue } from "../../services/extraction.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

// Ensure local uploads directory exists
const uploadsDir = fs.existsSync(path.resolve(process.cwd(), "backend"))
  ? path.resolve(process.cwd(), "backend", "uploads", "documents")
  : path.resolve(process.cwd(), "uploads", "documents");
ensureUploadsDirectory(uploadsDir);

// Multer upload middleware
export const handleDocUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).fields([
  { name: "file", maxCount: 1 },
  { name: "document", maxCount: 1 },
]);

/**
 * Controller for Student Documents Page
 */
export const studentDocumentsController = {
  /**
   * GET /api/student/documents/types & /api/documents/types
   */
  getDocumentTypes(req, res) {
    return res.json({
      ok: true,
      types: DOC_TYPES,
      maxSizeBytes: 5 * 1024 * 1024,
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    });
  },

  /**
   * GET /api/student/documents & /api/documents
   * Lists all documents uploaded by student
   */
  async getDocuments(req, res) {
    res.set("Cache-Control", "private, no-store");
    try {
      const userId = String(req.userId || req.user?._id);
      const rawDocs = await Document.find({
        $or: [{ userId }, { studentId: userId }],
      })
        .sort({ uploadedAt: -1, createdAt: -1 })
        .lean();

      const documents = rawDocs.map((doc) => ({
        ...doc,
        _id: String(doc._id),
        name: doc.originalName || doc.name || doc.filename || "Document",
        statusDisplay: formatDocumentStatus(doc.status),
        fileUrl: `/api/student/documents/${doc._id}/file`,
      }));

      return res.json({
        ok: true,
        documents,
        count: documents.length,
      });
    } catch (err) {
      console.error("Get student documents error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch documents." });
    }
  },

  /**
   * POST /api/student/documents/upload & /api/student/documents & /api/documents
   */
  async uploadDocument(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const file = (req.files?.file && req.files.file[0]) || (req.files?.document && req.files.document[0]) || req.file;

      if (!file) {
        return res.status(400).json({ ok: false, message: "No document file uploaded." });
      }

      const documentType = req.body.type || req.body.documentType || "other";

      // Size check
      if (file.size < 1024 || file.size > 5 * 1024 * 1024) {
        return res.status(400).json({
          ok: false,
          message: "File size must be between 1 KB and 5 MB.",
        });
      }

      // Generate filename and save to disk
      const safeFilename = generateSafeFilename(file.originalname);
      const filePath = path.join(uploadsDir, `${Date.now()}_${safeFilename}`);
      fs.writeFileSync(filePath, file.buffer);

      const newDoc = await Document.create({
        studentId: userId,
        userId,
        type: documentType,
        originalName: file.originalname,
        filename: path.basename(filePath),
        filePath,
        mimeType: file.mimetype,
        fileSize: file.size,
        status: "pending",
        uploadedAt: new Date(),
        history: [
          {
            status: "pending",
            timestamp: new Date(),
            note: "File uploaded successfully. Queued for validation.",
          },
        ],
      });

      // Trigger OCR extraction in background
      try {
        if (extractionQueue && typeof extractionQueue.add === "function") {
          extractionQueue.add({ documentId: newDoc._id, filePath, type: documentType });
        }
      } catch (ocrErr) {
        console.warn("OCR queue trigger warning:", ocrErr.message);
      }

      await recordAudit({
        userId,
        action: "document_uploaded",
        entityType: "Document",
        entityId: newDoc._id,
        req,
      }).catch(() => {});

      invalidateStudentCache(userId);

      return res.status(201).json({
        ok: true,
        message: "Document uploaded successfully.",
        document: {
          ...newDoc.toObject(),
          name: newDoc.originalName,
          statusDisplay: formatDocumentStatus(newDoc.status),
        },
      });
    } catch (err) {
      console.error("Upload document error:", err);
      return res.status(500).json({ ok: false, message: "Failed to upload document." });
    }
  },

  /**
   * GET /api/student/documents/:id/history
   */
  async getDocumentHistory(req, res) {
    try {
      const { id } = req.params;
      const userId = String(req.userId || req.user?._id);

      const doc = await Document.findOne({
        _id: id,
        $or: [{ userId }, { studentId: userId }],
      }).lean();

      if (!doc) {
        return res.status(404).json({ ok: false, message: "Document not found." });
      }

      return res.json({ ok: true, history: doc.history || [] });
    } catch (err) {
      console.error("Get document history error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch document history." });
    }
  },

  /**
   * POST /api/student/documents/:id/confirm
   */
  async confirmExtraction(req, res) {
    try {
      const { id } = req.params;
      const userId = String(req.userId || req.user?._id);
      const { confirmedValues } = req.body;

      const doc = await Document.findOne({
        _id: id,
        $or: [{ userId }, { studentId: userId }],
      });

      if (!doc) {
        return res.status(404).json({ ok: false, message: "Document not found." });
      }

      doc.status = "verified";
      doc.verifiedAt = new Date();
      doc.history.push({
        status: "verified",
        timestamp: new Date(),
        note: "Data confirmed by student.",
      });

      if (confirmedValues) {
        doc.extractedData = { ...(doc.extractedData || {}), ...confirmedValues };
      }

      await doc.save();
      invalidateStudentCache(userId);

      return res.json({ ok: true, message: "Extraction confirmed.", document: doc });
    } catch (err) {
      console.error("Confirm extraction error:", err);
      return res.status(500).json({ ok: false, message: "Failed to confirm extraction." });
    }
  },

  /**
   * DELETE /api/student/documents/:id
   */
  async deleteDocument(req, res) {
    try {
      const { id } = req.params;
      const userId = String(req.userId || req.user?._id);

      const doc = await Document.findOne({
        _id: id,
        $or: [{ userId }, { studentId: userId }],
      });

      if (!doc) {
        return res.status(404).json({ ok: false, message: "Document not found." });
      }

      // Remove file from disk if exists
      if (doc.filePath && fs.existsSync(doc.filePath)) {
        try {
          fs.unlinkSync(doc.filePath);
        } catch (e) {
          console.warn("Could not delete file from disk:", e.message);
        }
      }

      await Document.findByIdAndDelete(id);
      invalidateStudentCache(userId);

      return res.json({ ok: true, message: "Document deleted successfully." });
    } catch (err) {
      console.error("Delete document error:", err);
      return res.status(500).json({ ok: false, message: "Failed to delete document." });
    }
  },

  /**
   * GET /api/student/documents/:id/file
   */
  async serveDocumentFile(req, res) {
    try {
      const { id } = req.params;
      const userId = String(req.userId || req.user?._id);

      const doc = await Document.findOne({
        _id: id,
        $or: [{ userId }, { studentId: userId }],
      });

      if (!doc || !doc.filePath || !fs.existsSync(doc.filePath)) {
        return res.status(404).json({ ok: false, message: "File not found on server." });
      }

      res.setHeader("Content-Type", doc.mimeType || "application/octet-stream");
      res.setHeader("Content-Disposition", `inline; filename="${doc.originalName || "document"}"`);
      return fs.createReadStream(doc.filePath).pipe(res);
    } catch (err) {
      console.error("Serve document file error:", err);
      return res.status(500).json({ ok: false, message: "Failed to read file." });
    }
  },
};

export default studentDocumentsController;
