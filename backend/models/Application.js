import mongoose from "mongoose";

const ruleCheckSchema = new mongoose.Schema(
  {
    rule: { type: String },
    passed: { type: Boolean },
    studentValue: { type: mongoose.Schema.Types.Mixed },
    clauseRef: { type: String }
  },
  { _id: false }
);

const docSchema = new mongoose.Schema(
  {
    name: { type: String },
    url: { type: String },
    verified: { type: Boolean, default: false },
    verifyStatus: { type: String },
    verifyReason: { type: String }
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    scholarshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scholarship",
      required: true,
      index: true
    },

    status: {
      type: String,
      enum: [
        "draft",
        "submitted",
        "under_review",
        "needs_action",
        "approved",
        "rejected",
        "awarded",
        "withdrawn"
      ],
      default: "draft"
    },

    // Provider shortlist flag
    shortlisted: {
      type: Boolean,
      default: false,
      index: true
    },

    // Optimistic concurrency version
    version: {
      type: Number,
      default: 1
    },

    eligibilityResult: {
      eligible: { type: Boolean },
      rulesChecked: [ruleCheckSchema]
    },

    documents: [docSchema],

    notes: { type: String, trim: true },

    submittedAt: { type: Date },
    reviewedAt: { type: Date },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    rejectionReason: { type: String, trim: true },

    // Student Answers to Scholarship Application Questions (Section 5.3)
    answers: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },

    // Frozen snapshot of student's complete profile at submission time (Section 5.5)
    profileSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },

    // Frozen snapshot of attached documents and versions at submission time (Section 5.5)
    applicationDocuments: [
      {
        documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document" },
        version: { type: Number, default: 1 },
        type: { type: String },
        originalName: { type: String },
        status: { type: String },
        verified: { type: Boolean, default: false }
      }
    ],

    // Optional student withdrawal reason (Section 5.6)
    withdrawalReason: { type: String, trim: true, default: null }
  },
  { timestamps: true }
);

applicationSchema.virtual("profile_snapshot").get(function () {
  return this.profileSnapshot;
});

applicationSchema.virtual("application_documents").get(function () {
  return this.applicationDocuments;
});

applicationSchema.set("toJSON", { virtuals: true });
applicationSchema.set("toObject", { virtuals: true });

applicationSchema.index({ studentId: 1, status: 1 });
applicationSchema.index({ studentId: 1, scholarshipId: 1 });

const Application = mongoose.model("Application", applicationSchema);

export default Application;
