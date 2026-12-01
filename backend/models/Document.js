import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        "marksheet",
        "marksheet_10",
        "marksheet_12",
        "income_certificate",
        "caste_certificate",
        "id_proof",
        "aadhaar",
        "college_id",
        "photo",
        "bonafide",
        "bank_proof",
        "bank_passbook",
        "other",
      ],
      required: true,
      index: true,
    },
    // Versioning (Section 3.3)
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    replacesDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      default: null,
      index: true,
    },
    originalName: {
      type: String,
      trim: true,
    },
    mimeType: {
      type: String,
      trim: true,
    },
    size: {
      type: Number,
    },
    // File storage path on disk (Section 3.2, 3.7)
    filePath: {
      type: String,
      default: null,
    },
    // Security & Malware Scan status (Section 3.2)
    scanStatus: {
      type: String,
      enum: ["clean", "infected", "scan_failed"],
      default: "clean",
      index: true,
    },
    status: {
      type: String,
      enum: [
        "uploaded",
        "processing",
        "extracted",
        "needs_manual_entry",
        "pending",
        "verified",
        "rejected",
        "reupload_requested",
        "scan_failed",
        "consent_withdrawn",
      ],
      default: "uploaded",
      index: true,
    },
    url: {
      type: String,
      trim: true,
    },
    // Original raw OCR values extracted by the machine (immutable history - Section 3.4)
    extractedOriginal: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Extraction confidence metrics (Section 3.6)
    confidence: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Values confirmed / edited by the student (Section 3.4)
    confirmedValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Legacy extractedData for backwards compatibility
    extractedData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Verifier corrected / confirmed values
    verifiedValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Field-by-field verification checks ('match' | 'mismatch' | 'unreadable')
    fieldChecks: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Structured reason code for rejection or reupload
    reasonCode: {
      type: String,
      enum: [
        "unreadable",
        "expired",
        "wrong_document",
        "name_mismatch",
        "value_mismatch",
        "incomplete",
        "suspected_tampering",
        "other",
        null,
      ],
      default: null,
    },
    // Fraud / Tampering flag
    flagged: {
      type: Boolean,
      default: false,
      index: true,
    },
    flagReason: {
      type: String,
      default: null,
    },
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    flaggedAt: {
      type: Date,
      default: null,
    },
    // Verification Queue Claiming
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    claimExpiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    dueAt: {
      type: Date,
      default: null,
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewNote: {
      type: String,
      default: null,
    },
    reviewerFeedback: {
      type: String,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual aliases for snake_case and studentId compatibility
documentSchema.virtual("studentId").get(function () {
  return this.userId;
});
documentSchema.virtual("studentId").set(function (val) {
  this.userId = val;
});

documentSchema.virtual("replaces_document_id").get(function () {
  return this.replacesDocumentId;
});
documentSchema.virtual("replaces_document_id").set(function (val) {
  this.replacesDocumentId = val;
});

documentSchema.virtual("extracted_original").get(function () {
  return this.extractedOriginal;
});
documentSchema.virtual("extracted_original").set(function (val) {
  this.extractedOriginal = val;
});

documentSchema.virtual("confirmed_values").get(function () {
  return this.confirmedValues;
});
documentSchema.virtual("confirmed_values").set(function (val) {
  this.confirmedValues = val;
});

// Indexes for fast lookup and version ordering
documentSchema.index({ userId: 1, type: 1, version: -1 });
documentSchema.index({ userId: 1, type: 1, createdAt: -1 });
documentSchema.index({ userId: 1, status: 1 });

const Document = mongoose.model("Document", documentSchema);

export default Document;
