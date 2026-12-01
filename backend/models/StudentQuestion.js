import mongoose from "mongoose";

const studentQuestionSchema = new mongoose.Schema(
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
      required: false,
      default: null,
      index: true,
    },
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    answer: {
      type: String,
      default: null,
    },
    answered: {
      type: Boolean,
      default: false,
    },
    sources: {
      type: [String],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
      // 90 days TTL: 90 * 24 * 60 * 60 = 7,776,000 seconds
      expires: 7776000,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

studentQuestionSchema.index({ userId: 1, createdAt: -1 });

const StudentQuestion = mongoose.model("StudentQuestion", studentQuestionSchema);

export default StudentQuestion;
