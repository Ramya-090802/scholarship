import mongoose from "mongoose";

const applicationEvaluationSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    ruleVersion: {
      type: Number,
      default: 1,
    },
    status: {
      type: String,
      enum: ["eligible", "almost_eligible", "not_eligible", "incomplete"],
      required: true,
    },
    conditions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    evaluatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

applicationEvaluationSchema.index({ applicationId: 1, evaluatedAt: -1 });

const ApplicationEvaluation = mongoose.model(
  "ApplicationEvaluation",
  applicationEvaluationSchema
);

export default ApplicationEvaluation;
