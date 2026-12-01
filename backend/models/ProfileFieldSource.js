import mongoose from "mongoose";

const profileFieldSourceSchema = new mongoose.Schema(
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
    source: {
      type: String,
      enum: ["self", "document", "admin"],
      default: "self",
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      default: null,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

profileFieldSourceSchema.index({ userId: 1, field: 1 }, { unique: true });

const ProfileFieldSource = mongoose.model("ProfileFieldSource", profileFieldSourceSchema);

export default ProfileFieldSource;
