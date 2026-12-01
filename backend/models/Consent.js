import mongoose from "mongoose";

const consentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["document_processing", "terms", "privacy"],
      required: true,
    },
    version: {
      type: String,
      required: true,
      default: "1.0.0",
    },
    granted: {
      type: Boolean,
      required: true,
      default: false,
    },
    ipHash: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

consentSchema.index({ userId: 1, purpose: 1 });

const Consent = mongoose.model("Consent", consentSchema);

export default Consent;
