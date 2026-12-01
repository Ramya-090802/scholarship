import mongoose from "mongoose";

const profileHistorySchema = new mongoose.Schema(
  {
    userId: {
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
    oldValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    source: {
      type: String,
      enum: ["self", "document", "admin", "extracted", "manual"],
      default: "self",
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

profileHistorySchema.index({ userId: 1, createdAt: -1 });

const ProfileHistory = mongoose.model("ProfileHistory", profileHistorySchema);

export default ProfileHistory;
