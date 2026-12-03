import StudentProfile from "../../models/StudentProfile.js";
import User from "../../models/User.js";
import Document from "../../models/Document.js";
import Consent from "../../models/Consent.js";
import ProfileHistory from "../../models/ProfileHistory.js";
import ProfileFieldSource from "../../models/ProfileFieldSource.js";
import { calculateCompletion, calculateAgeFromDob } from "../../services/profile.js";
import { recordAudit } from "../../services/audit.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

const allowedProfileFields = [
  "fullName",
  "email",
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
  "preferredLanguage",
];

function formatSectionsData(raw, user, calculatedAge) {
  const p = {
    dateOfBirth: raw.dateOfBirth ? new Date(raw.dateOfBirth).toISOString().split("T")[0] : "",
    age: calculatedAge,
    gender: raw.gender || "prefer_not_to_say",
    category: raw.category || "",
    state: raw.state || "",
    district: raw.district || "",
    pincode: raw.pincode || "",
    address: raw.address || "",
    mobile: raw.mobile || "",
    disability: Boolean(raw.disability),
    preferredLanguage: raw.preferredLanguage || "en",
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

/**
 * Controller for Student Profile Page
 */
export const studentProfileController = {
  /**
   * GET /api/student/profile
   */
  async getProfile(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      let [profile, user, docs] = await Promise.all([
        StudentProfile.findOne({ userId }),
        User.findById(userId).select("name email emailVerified").lean(),
        Document.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
      ]);

      if (!profile) {
        profile = await StudentProfile.create({
          userId,
          fullName: user?.name || req.user?.name || "",
          email: user?.email || req.user?.email || "",
          profileCompletion: 0,
        });
      }

      const raw = profile.toObject ? profile.toObject() : profile;
      const calculatedAge = calculateAgeFromDob(raw.dateOfBirth);

      // Keep age in sync in DB if different
      if (calculatedAge !== null && profile.age !== calculatedAge) {
        profile.age = calculatedAge;
        await profile.save().catch(() => {});
      }

      const stats = await calculateCompletion(raw, userId, docs);

      // Keep profileCompletion in sync in DB
      if (profile.profileCompletion !== stats.completion) {
        profile.profileCompletion = stats.completion;
        await profile.save().catch(() => {});
      }

      const sectionsData = formatSectionsData(raw, user, calculatedAge);
      const fieldSources = await ProfileFieldSource.find({ userId }).lean().catch(() => []);

      return res.json({
        ok: true,
        profile: {
          ...raw,
          fullName: user?.name || raw.fullName || "",
          email: user?.email || raw.email || "",
          calculatedAge,
          age: calculatedAge,
          completion: stats.completion,
          completionPercentage: stats.completion,
          profileCompletion: stats.completion,
        },
        personal: sectionsData.personal,
        academic: sectionsData.academic,
        financial: sectionsData.financial,
        completion: stats.completion,
        completionPercentage: stats.completion,
        breakdown: stats.breakdown,
        sections: stats.breakdown,
        missing: stats.missing || [],
        calculatedAge,
        stats,
        fieldSources,
      });
    } catch (err) {
      console.error("Get student profile error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch student profile." });
    }
  },

  /**
   * PUT /api/student/profile/:section or PUT /api/student/profile
   * Update personal, academic, financial or other profile sections
   */
  async updateSection(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const section = req.params.section || req.body.section || "general";
      const updates = req.body || {};

      let profile = await StudentProfile.findOne({ userId });
      if (!profile) {
        profile = new StudentProfile({ userId });
      }

      const user = await User.findById(userId).select("name email").lean();

      const allowedUpdates = {};
      for (const field of allowedProfileFields) {
        if (updates[field] !== undefined) {
          allowedUpdates[field] = updates[field];
        }
      }

      // Normalization helpers
      if (allowedUpdates.income !== undefined) {
        const inc = allowedUpdates.income === "" || allowedUpdates.income === null ? null : Number(allowedUpdates.income);
        allowedUpdates.income = inc;
        allowedUpdates.annualFamilyIncome = inc;
      } else if (allowedUpdates.annualFamilyIncome !== undefined) {
        const inc = allowedUpdates.annualFamilyIncome === "" || allowedUpdates.annualFamilyIncome === null ? null : Number(allowedUpdates.annualFamilyIncome);
        allowedUpdates.income = inc;
        allowedUpdates.annualFamilyIncome = inc;
      }

      if (allowedUpdates.marks !== undefined) {
        const m = allowedUpdates.marks === "" || allowedUpdates.marks === null ? null : Number(allowedUpdates.marks);
        allowedUpdates.marks = m;
        allowedUpdates.marksPercentage = m;
      } else if (allowedUpdates.marksPercentage !== undefined) {
        const m = allowedUpdates.marksPercentage === "" || allowedUpdates.marksPercentage === null ? null : Number(allowedUpdates.marksPercentage);
        allowedUpdates.marks = m;
        allowedUpdates.marksPercentage = m;
      }

      if (allowedUpdates.category === "") {
        allowedUpdates.category = null;
      }

      if (allowedUpdates.level !== undefined) {
        allowedUpdates.educationLevel = allowedUpdates.level;
      } else if (allowedUpdates.educationLevel !== undefined) {
        allowedUpdates.level = allowedUpdates.educationLevel;
      }

      if (allowedUpdates.currentYear !== undefined) {
        const yr = allowedUpdates.currentYear === "" || allowedUpdates.currentYear === null ? null : Number(allowedUpdates.currentYear);
        allowedUpdates.currentYear = yr;
        allowedUpdates.yearOfStudy = yr;
      } else if (allowedUpdates.yearOfStudy !== undefined) {
        const yr = allowedUpdates.yearOfStudy === "" || allowedUpdates.yearOfStudy === null ? null : Number(allowedUpdates.yearOfStudy);
        allowedUpdates.currentYear = yr;
        allowedUpdates.yearOfStudy = yr;
      }

      if (allowedUpdates.dateOfBirth !== undefined) {
        if (allowedUpdates.dateOfBirth) {
          const dob = new Date(allowedUpdates.dateOfBirth);
          allowedUpdates.dateOfBirth = dob;
          allowedUpdates.age = calculateAgeFromDob(dob);
        } else {
          allowedUpdates.dateOfBirth = null;
          allowedUpdates.age = null;
        }
      }

      // Numeric parsing for CGPA, marks10, marks12, previousPercentage, familyMembers
      if (allowedUpdates.cgpa !== undefined) {
        allowedUpdates.cgpa = allowedUpdates.cgpa === "" || allowedUpdates.cgpa === null ? null : Number(allowedUpdates.cgpa);
      }
      if (allowedUpdates.marks10 !== undefined) {
        allowedUpdates.marks10 = allowedUpdates.marks10 === "" || allowedUpdates.marks10 === null ? null : Number(allowedUpdates.marks10);
      }
      if (allowedUpdates.marks12 !== undefined) {
        allowedUpdates.marks12 = allowedUpdates.marks12 === "" || allowedUpdates.marks12 === null ? null : Number(allowedUpdates.marks12);
      }
      if (allowedUpdates.previousPercentage !== undefined) {
        allowedUpdates.previousPercentage = allowedUpdates.previousPercentage === "" || allowedUpdates.previousPercentage === null ? null : Number(allowedUpdates.previousPercentage);
      }
      if (allowedUpdates.familyMembers !== undefined) {
        allowedUpdates.familyMembers = allowedUpdates.familyMembers === "" || allowedUpdates.familyMembers === null ? null : Number(allowedUpdates.familyMembers);
      }

      // Apply updates to profile document
      Object.assign(profile, allowedUpdates);

      // Re-calculate completion
      const docs = await Document.find({ $or: [{ userId }, { studentId: userId }] }).lean();
      const stats = await calculateCompletion(profile.toObject(), userId, docs);
      profile.profileCompletion = stats.completion;

      await profile.save();

      // Record profile history asynchronously
      for (const [key, value] of Object.entries(allowedUpdates)) {
        ProfileHistory.create({
          userId,
          fieldName: key,
          oldValue: profile[key] !== undefined ? String(profile[key]) : null,
          newValue: String(value),
          source: "manual",
          section: section || "general",
        }).catch(() => {});
      }

      // Audit log
      recordAudit({
        userId,
        action: "profile_updated",
        entityType: "StudentProfile",
        entityId: profile._id,
        details: { section, updatedFields: Object.keys(allowedUpdates) },
        req,
      }).catch(() => {});

      // Invalidate cache
      invalidateStudentCache(userId);

      const calculatedAge = calculateAgeFromDob(profile.dateOfBirth);
      const raw = profile.toObject();
      const sectionsData = formatSectionsData(raw, user, calculatedAge);

      const sectionLabels = {
        personal: "Personal Information",
        academic: "Academic Details",
        financial: "Financial Details",
        general: "Profile",
      };
      const label = sectionLabels[section] || "Profile";

      return res.json({
        ok: true,
        message: `${label} saved successfully!`,
        profile: {
          ...raw,
          fullName: user?.name || raw.fullName || "",
          email: user?.email || raw.email || "",
          calculatedAge,
          age: calculatedAge,
          completion: stats.completion,
          completionPercentage: stats.completion,
          profileCompletion: stats.completion,
        },
        personal: sectionsData.personal,
        academic: sectionsData.academic,
        financial: sectionsData.financial,
        completion: stats.completion,
        completionPercentage: stats.completion,
        breakdown: stats.breakdown,
        sections: stats.breakdown,
        missing: stats.missing || [],
        calculatedAge,
        stats,
      });
    } catch (err) {
      console.error("Update profile section error:", err);
      return res.status(500).json({ ok: false, message: "Failed to update profile section." });
    }
  },

  /**
   * POST /api/student/profile/consent
   */
  async saveConsent(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const { purpose, granted, termsVersion } = req.body;

      const consent = await Consent.findOneAndUpdate(
        { userId, purpose },
        {
          granted: Boolean(granted),
          termsVersion: termsVersion || "1.0",
          updatedAt: new Date(),
        },
        { upsert: true, new: true }
      );

      return res.json({ ok: true, consent });
    } catch (err) {
      return res.status(500).json({ ok: false, message: "Failed to update consent." });
    }
  },

  /**
   * GET /api/student/profile/history
   */
  async getProfileHistory(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const history = await ProfileHistory.find({ userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return res.json({ ok: true, history });
    } catch (err) {
      return res.status(500).json({ ok: false, message: "Failed to fetch profile history." });
    }
  },

  /**
   * GET /api/student/privacy/export
   */
  async exportProfileData(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const [profile, history, consents] = await Promise.all([
        StudentProfile.findOne({ userId }).lean(),
        ProfileHistory.find({ userId }).lean(),
        Consent.find({ userId }).lean(),
      ]);

      return res.json({
        ok: true,
        exportDate: new Date().toISOString(),
        userId,
        profile,
        history,
        consents,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, message: "Failed to export profile data." });
    }
  },

  /**
   * GET /api/student/privacy/consents
   */
  async getConsents(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const consents = await Consent.find({ userId }).lean();
      return res.json({ ok: true, consents });
    } catch (err) {
      return res.status(500).json({ ok: false, message: "Failed to fetch consents." });
    }
  },

  /**
   * PUT /api/student/privacy/consents
   */
  async updateConsent(req, res) {
    try {
      const userId = req.userId || req.user?._id;
      const { purpose, granted } = req.body;
      const consent = await Consent.findOneAndUpdate(
        { userId, purpose },
        { granted: Boolean(granted), updatedAt: new Date() },
        { upsert: true, new: true }
      );
      return res.json({ ok: true, consent });
    } catch (err) {
      return res.status(500).json({ ok: false, message: "Failed to update consent." });
    }
  },
};

export default studentProfileController;
