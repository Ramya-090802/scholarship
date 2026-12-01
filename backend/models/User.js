import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    // Null for Google-only accounts
    passwordHash: {
      type: String,
      default: null
    },

    role: {
      type: String,
      enum: ["student", "admin", "provider", "verifier", "superadmin", "deactivated"],
      default: "student"
    },

    status: {
      type: String,
      enum: ["active", "suspended", "deleted", "pending"],
      default: "active"
    },

    // Google OAuth fields
    googleId: {
      type: String,
      default: null,
      index: true,
      sparse: true
    },

    avatar: {
      type: String,
      default: null
    },

    emailVerified: {
      type: Boolean,
      default: false
    },

    // "local" = email+password, "google" = Google-only, "both" = linked
    provider: {
      type: String,
      enum: ["local", "google", "both"],
      default: "local"
    },

    // Session invalidation / force-logout version
    tokenVersion: {
      type: Number,
      default: 1
    },

    // Timestamp of most recent successful login
    lastLoginAt: {
      type: Date,
      default: null
    },

    // Account soft-deletion request timestamp (7-day grace period)
    deletionRequestedAt: {
      type: Date,
      default: null
    },

    // Grace period deadline until hard purge
    deletionGraceUntil: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);

export default User;
