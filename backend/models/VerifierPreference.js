import mongoose from "mongoose";

const verifierPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    officerName: {
      type: String,
      trim: true,
      default: "Verifier Officer",
    },
    department: {
      type: String,
      trim: true,
      default: "Central Verification Cell — Higher Education",
    },
    confidenceThreshold: {
      type: Number,
      default: 75,
      min: 50,
      max: 99,
    },
    autoAdvance: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const VerifierPreference = mongoose.model("VerifierPreference", verifierPreferenceSchema);

export default VerifierPreference;
