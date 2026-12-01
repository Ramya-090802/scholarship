import mongoose from "mongoose";

const providerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    organization: {
      type: String,
      required: true,
      trim: true,
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: "TRUST-KA-2018-9410",
    },
    contactPerson: {
      type: String,
      trim: true,
    },
    nodalBank: {
      type: String,
      trim: true,
    },
    autoReviewThreshold: {
      type: String,
      default: "85",
      trim: true,
    },
    type: {
      type: String,
      enum: ["government", "trust", "university", "corporate", "other"],
      required: true,
    },
    website: {
      type: String,
      trim: true,
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },
    contactPhone: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    verified: {
      type: Boolean,
      default: false,
      index: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

const ProviderProfile = mongoose.model("ProviderProfile", providerProfileSchema);
export default ProviderProfile;
