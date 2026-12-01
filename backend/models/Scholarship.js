import mongoose from "mongoose";

const scholarshipSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    provider: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    educationLevels: [{
      type: String,
      enum: [
        "school",
        "intermediate",
        "diploma",
        "undergraduate",
        "postgraduate",
        "other"
      ]
    }],

    eligibleStates: [{
      type: String,
      trim: true
    }],

    eligibleCategories: [{
      type: String,
      enum: [
        "General",
        "OBC",
        "SC",
        "ST",
        "EWS",
        "Other",
        "Prefer not to say"
      ]
    }],

    minMarksPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },

    maxFamilyIncome: {
      type: Number,
      min: 0
    },

    deadline: {
      type: Date
    },

    amount: {
      type: Number,
      default: 50000
    },

    amountPeriod: {
      type: String,
      enum: ["year", "month", "one_time"],
      default: "year"
    },

    status: {
      type: String,
      enum: ["draft", "pending", "published", "rejected", "closed", "archived"],
      default: "draft",
      index: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true
    },

    budget: {
      type: Number,
      default: null
    },

    ruleVersion: {
      type: Number,
      default: 1
    },

    rules: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },

    pendingRules: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },

    pendingRuleVersion: {
      type: Number,
      default: null
    },

    requiredDocuments: [{
      type: String,
      trim: true
    }],

    // Custom Application Questions (Section 5.3)
    applicationQuestions: [
      {
        id: { type: String, required: true },
        type: {
          type: String,
          enum: ["short_text", "long_text", "yes_no", "choice", "file"],
          default: "short_text"
        },
        prompt: { type: String, required: true },
        required: { type: Boolean, default: false },
        options: [{ type: String }]
      }
    ],

    closeNote: {
      type: String,
      default: null
    },

    closedAt: {
      type: Date,
      default: null
    },

    applicationUrl: {
      type: String,
      trim: true
    },

    awardAmount: {
      type: String,
      trim: true
    },

    sourceUrl: {
      type: String,
      default: "https://scholarships.gov.in",
      trim: true
    },

    lastVerifiedAt: {
      type: Date
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

scholarshipSchema.virtual("application_questions").get(function () {
  return this.applicationQuestions;
});

scholarshipSchema.set("toJSON", { virtuals: true });
scholarshipSchema.set("toObject", { virtuals: true });

scholarshipSchema.index({ status: 1, deadline: 1 });
scholarshipSchema.index({ isActive: 1, deadline: 1 });

const Scholarship = mongoose.model(
  "Scholarship",
  scholarshipSchema
);

export default Scholarship;