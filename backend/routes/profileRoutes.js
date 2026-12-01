import express from "express";
import StudentProfile from "../models/StudentProfile.js";
import User from "../models/User.js";
import Document from "../models/Document.js";
import { requireAuth } from "../middleware/auth.js";
import { calculateCompletion, calculateAgeFromDob } from "../services/profile.js";
import { invalidateStudentCache } from "./studentRoutes.js";

const router = express.Router();
const allowedFields = [
  "dateOfBirth",
  "gender",
  "state",
  "district",
  "pincode",
  "address",
  "mobile",
  "disability",
  "interests",
  "educationLevel",
  "level",
  "institution",
  "course",
  "yearOfStudy",
  "currentYear",
  "marksPercentage",
  "marks",
  "cgpa",
  "marks10",
  "marks12",
  "previousQualification",
  "previousPercentage",
  "entranceExam",
  "annualFamilyIncome",
  "income",
  "incomeCertificateAvailable",
  "guardianOccupation",
  "familyMembers",
  "category",
];

const getProfileData = (body) => {
  const data = {};

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  }

  if (data.dateOfBirth) {
    data.age = calculateAgeFromDob(data.dateOfBirth);
  }

  return data;
};

// All profile routes require login
router.use(requireAuth);

function formatSections(raw, user, calculatedAge) {
  const p = {
    dateOfBirth: raw.dateOfBirth ? new Date(raw.dateOfBirth).toISOString().split("T")[0] : "",
    age: calculatedAge,
    gender: raw.gender || "prefer_not_to_say",
    category: raw.category || "General",
    state: raw.state || "",
    district: raw.district || "",
    pincode: raw.pincode || "",
    address: raw.address || "",
    mobile: raw.mobile || "",
    disability: Boolean(raw.disability),
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    interestsText: Array.isArray(raw.interests) ? raw.interests.join(", ") : (raw.interests || ""),
  };

  const a = {
    level: raw.level || raw.educationLevel || "undergraduate",
    course: raw.course || "",
    institution: raw.institution || "",
    currentYear: raw.currentYear != null ? String(raw.currentYear) : (raw.yearOfStudy != null ? String(raw.yearOfStudy) : "1"),
    marks: raw.marks != null ? String(raw.marks) : (raw.marksPercentage != null ? String(raw.marksPercentage) : ""),
    cgpa: raw.cgpa != null ? String(raw.cgpa) : "",
    marks10: raw.marks10 != null ? String(raw.marks10) : "",
    marks12: raw.marks12 != null ? String(raw.marks12) : "",
    previousQualification: raw.previousQualification || "",
    previousPercentage: raw.previousPercentage != null ? String(raw.previousPercentage) : "",
    entranceExam: raw.entranceExam || "",
  };

  const f = {
    income: raw.income != null ? String(raw.income) : (raw.annualFamilyIncome != null ? String(raw.annualFamilyIncome) : ""),
    incomeCertificateAvailable: Boolean(raw.incomeCertificateAvailable),
    guardianOccupation: raw.guardianOccupation || "",
    familyMembers: raw.familyMembers != null ? String(raw.familyMembers) : "",
  };

  return { personal: p, academic: a, financial: f };
}

// GET: View logged-in student's profile
router.get("/", async (req, res) => {
  try {
    const [profile, user, docs] = await Promise.all([
      StudentProfile.findOne({ userId: req.userId }),
      User.findById(req.userId).select("name email").lean(),
      Document.find({ $or: [{ userId: req.userId }, { studentId: req.userId }] }).lean(),
    ]);

    if (!profile) {
      const stats = await calculateCompletion(null, req.userId, docs);
      return res.status(200).json({
        ok: true,
        profile: null,
        personal: {},
        academic: {},
        financial: {},
        completion: stats.completion,
        completionPercentage: stats.completion,
        breakdown: stats.breakdown,
        missing: stats.missing
      });
    }

    const raw = profile.toObject ? profile.toObject() : profile;
    const calculatedAge = calculateAgeFromDob(raw.dateOfBirth);
    const stats = await calculateCompletion(raw, req.userId, docs);
    const sections = formatSections(raw, user, calculatedAge);

    res.json({
      ok: true,
      profile: {
        ...raw,
        fullName: user?.name || raw.fullName || "",
        email: user?.email || raw.email || "",
        calculatedAge,
        age: calculatedAge,
        completion: stats.completion,
        completionPercentage: stats.completion,
      },
      personal: sections.personal,
      academic: sections.academic,
      financial: sections.financial,
      completion: stats.completion,
      completionPercentage: stats.completion,
      breakdown: stats.breakdown,
      missing: stats.missing
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Unable to retrieve profile"
    });
  }
});

// POST: Create student profile
router.post("/", async (req, res) => {
  try {
    const existingProfile = await StudentProfile.findOne({
      userId: req.userId
    });

    if (existingProfile) {
      return res.status(409).json({
        message: "Profile already exists. Please update it."
      });
    }
    const profile = await StudentProfile.create({
  ...getProfileData(req.body),
  userId: req.userId
});
    invalidateStudentCache(req.userId);
    res.status(201).json({
      message: "Student profile created successfully",
      profile
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({
      message: "Unable to create profile. Check your input."
    });
  }
});

// PUT: Update logged-in student's profile
router.put("/", async (req, res) => {
  try {
    const profile = await StudentProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: getProfileData(req.body) },
      {
        new: true,
        runValidators: true,
        upsert: true,          // create if doesn't exist (new Google/OAuth users)
        setDefaultsOnInsert: true,
      }
    );

    invalidateStudentCache(req.userId);

    const [user, docs] = await Promise.all([
      User.findById(req.userId).select("name email").lean(),
      Document.find({ $or: [{ userId: req.userId }, { studentId: req.userId }] }).lean(),
    ]);

    const raw = profile.toObject ? profile.toObject() : profile;
    const calculatedAge = calculateAgeFromDob(raw.dateOfBirth);
    const stats = await calculateCompletion(raw, req.userId, docs);
    const sections = formatSections(raw, user, calculatedAge);

    if (profile.profileCompletion !== stats.completion) {
      profile.profileCompletion = stats.completion;
      await profile.save().catch(() => {});
    }

    res.json({
      ok: true,
      message: "Student profile saved successfully",
      profile: {
        ...raw,
        fullName: user?.name || raw.fullName || "",
        email: user?.email || raw.email || "",
        calculatedAge,
        age: calculatedAge,
        completion: stats.completion,
        completionPercentage: stats.completion,
      },
      personal: sections.personal,
      academic: sections.academic,
      financial: sections.financial,
      completion: stats.completion,
      completionPercentage: stats.completion,
      breakdown: stats.breakdown,
      missing: stats.missing
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({
      message: "Unable to update profile. Check your input."
    });
  }
});

// POST /consent: Toggle or give consent for document verification
router.post("/consent", async (req, res) => {
  try {
    const { consent = true } = req.body;
    const profile = await StudentProfile.findOneAndUpdate(
      { userId: req.userId },
      { 
        $set: { 
          consentDocuments: Boolean(consent),
          consentGivenAt: consent ? new Date() : null
        } 
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    invalidateStudentCache(req.userId);
    res.json({
      success: true,
      message: consent ? "Document consent granted successfully" : "Document consent revoked",
      consentDocuments: profile.consentDocuments,
      consentGivenAt: profile.consentGivenAt
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Unable to update consent" });
  }
});

// GET /export: Download/export all user data
router.get("/export", async (req, res) => {
  try {
    const profile = await StudentProfile.findOne({ userId: req.userId });
    res.json({
      exportDate: new Date().toISOString(),
      userId: req.userId,
      profile: profile || null
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to export profile data" });
  }
});

// DELETE /: Delete user profile
router.delete("/", async (req, res) => {
  try {
    await StudentProfile.deleteOne({ userId: req.userId });
    invalidateStudentCache(req.userId);
    res.json({ message: "Student profile removed successfully" });
  } catch (error) {
    res.status(500).json({ message: "Unable to delete profile" });
  }
});

export default router;
