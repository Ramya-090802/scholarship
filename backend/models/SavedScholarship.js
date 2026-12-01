import mongoose from "mongoose";

const savedScholarshipSchema = new mongoose.Schema(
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
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

savedScholarshipSchema.index({ userId: 1, scholarshipId: 1 }, { unique: true });

const SavedScholarship = mongoose.model("SavedScholarship", savedScholarshipSchema);

export default SavedScholarship;
