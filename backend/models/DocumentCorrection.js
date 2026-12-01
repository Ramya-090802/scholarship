import mongoose from "mongoose";

const documentCorrectionSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    field: {
      type: String,
      required: true,
      trim: true,
    },
    studentValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    verifiedValue: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    verifierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

documentCorrectionSchema.index({ documentId: 1, field: 1 });
documentCorrectionSchema.index({ studentId: 1, createdAt: -1 });

const DocumentCorrection = mongoose.model(
  "DocumentCorrection",
  documentCorrectionSchema
);

export default DocumentCorrection;
