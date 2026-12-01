import mongoose from "mongoose";

const studentEvaluationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    scholarshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scholarship",
      required: true,
      index: true,
    },
    ruleVersion: {
      type: String,
      default: "1.0.0",
    },
    status: {
      type: String,
      enum: ["eligible", "almost_eligible", "incomplete", "not_eligible"],
      required: true,
    },
    evaluatedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

studentEvaluationSchema.index({ userId: 1, scholarshipId: 1 }, { unique: true });

const StudentEvaluation = mongoose.model("StudentEvaluation", studentEvaluationSchema);

export default StudentEvaluation;
