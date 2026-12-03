import mongoose from "mongoose";

const studentProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    // ── Personal Section ──
    dateOfBirth: {
      type: Date,
      default: null,
    },

    gender: {
      type: String,
      enum: ["female", "male", "other", "prefer_not_to_say"],
      default: "prefer_not_to_say",
    },

    category: {
      type: String,
      enum: [null, "General", "OBC", "SC", "ST", "EWS"],
      default: null,
    },

    state: {
      type: String,
      trim: true,
      default: "",
    },

    district: {
      type: String,
      trim: true,
      default: "",
    },

    pincode: {
      type: String,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    mobile: {
      type: String,
      trim: true,
      default: "",
    },

    disability: {
      type: Boolean,
      default: false,
    },

    interests: {
      type: [String],
      default: [],
    },

    // ── Academic Section ──
    level: {
      type: String,
      enum: ["school", "diploma", "undergraduate", "postgraduate", "phd"],
      default: "undergraduate",
    },

    course: {
      type: String,
      trim: true,
      default: "",
    },

    institution: {
      type: String,
      trim: true,
      default: "",
    },

    currentYear: {
      type: Number,
      min: 1,
      max: 10,
      default: 1,
    },

    marks: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    cgpa: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },

    marks10: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    marks12: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    previousQualification: {
      type: String,
      trim: true,
      default: "",
    },

    previousPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    entranceExam: {
      type: String,
      trim: true,
      default: "",
    },

    // ── Financial Section ──
    income: {
      type: Number,
      min: 0,
      default: null,
    },

    incomeCertificateAvailable: {
      type: Boolean,
      default: false,
    },

    guardianOccupation: {
      type: String,
      trim: true,
      default: "",
    },

    familyMembers: {
      type: Number,
      min: 1,
      default: null,
    },

    // ── Server-derived age and profile completion ──
    age: {
      type: Number,
      min: 0,
      default: null,
    },

    profileCompletion: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    // ── Backward-compatible Aliases (kept in sync automatically) ──
    educationLevel: {
      type: String,
      default: null,
    },

    yearOfStudy: {
      type: Number,
      default: null,
    },

    marksPercentage: {
      type: Number,
      default: null,
    },

    annualFamilyIncome: {
      type: Number,
      default: null,
    },

    // ── Consent tracking ──
    consentDocuments: {
      type: Boolean,
      default: false,
    },

    consentGivenAt: {
      type: Date,
      default: null,
    },

    preferredLanguage: {
      type: String,
      enum: ["en", "te", "hi"],
      default: "en",
    },
  },
  { timestamps: true }
);

// Middleware to keep alias fields synchronized
studentProfileSchema.pre("save", function () {
  if (this.level && !this.educationLevel) this.educationLevel = this.level;
  if (this.educationLevel && !this.level) this.level = this.educationLevel;

  if (this.currentYear !== undefined && this.yearOfStudy === undefined) this.yearOfStudy = this.currentYear;
  if (this.yearOfStudy !== undefined && this.currentYear === undefined) this.currentYear = this.yearOfStudy;

  if (this.marks !== undefined && this.marksPercentage === undefined) this.marksPercentage = this.marks;
  if (this.marksPercentage !== undefined && this.marks === undefined) this.marks = this.marksPercentage;

  if (this.income !== undefined && this.annualFamilyIncome === undefined) this.annualFamilyIncome = this.income;
  if (this.annualFamilyIncome !== undefined && this.income === undefined) this.income = this.annualFamilyIncome;
});

const StudentProfile = mongoose.model("StudentProfile", studentProfileSchema);

export default StudentProfile;
