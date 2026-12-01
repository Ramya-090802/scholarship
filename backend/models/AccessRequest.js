import mongoose from "mongoose";

const accessRequestSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["provider", "verifier"],
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    organization: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    position: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
    },
    consent: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "expired"],
      default: "pending",
      index: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewNote: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

accessRequestSchema.index({ email: 1, status: 1 });

const AccessRequest = mongoose.model("AccessRequest", accessRequestSchema);

export default AccessRequest;
