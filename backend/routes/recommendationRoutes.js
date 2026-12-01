import express from "express";
import StudentProfile from "../models/StudentProfile.js";
import Scholarship from "../models/Scholarship.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);

// Check whether one scholarship matches the student's exact rules
function checkEligibility(student, scholarship) {
  const checks = [];

  const addCheck = (name, status, reason) => {
    checks.push({ name, status, reason });
  };

  // Education level
  if (scholarship.educationLevels?.length) {
    if (!student.educationLevel) {
      addCheck("Education", "unknown", "Education level is missing");
    } else if (
      !scholarship.educationLevels.includes(student.educationLevel)
    ) {
      addCheck("Education", "fail", "Education level does not match");
    } else {
      addCheck("Education", "pass", "Education level matches");
    }
  }

  // State
  if (scholarship.eligibleStates?.length) {
    if (!student.state) {
      addCheck("State", "unknown", "Student state is missing");
    } else if (
      !scholarship.eligibleStates.some(
        state => state.toLowerCase() === student.state.toLowerCase()
      )
    ) {
      addCheck("State", "fail", "Student state is not eligible");
    } else {
      addCheck("State", "pass", "Student state matches");
    }
  }

  // Category
  if (scholarship.eligibleCategories?.length) {
    if (
      !student.category ||
      student.category === "Prefer not to say"
    ) {
      addCheck("Category", "unknown", "Category information is missing");
    } else if (!scholarship.eligibleCategories.includes(student.category)) {
      addCheck("Category", "fail", "Category does not match");
    } else {
      addCheck("Category", "pass", "Category matches");
    }
  }

  // Minimum marks
  if (scholarship.minMarksPercentage > 0) {
    if (student.marksPercentage == null) {
      addCheck("Marks", "unknown", "Academic marks are missing");
    } else if (
      student.marksPercentage < scholarship.minMarksPercentage
    ) {
      addCheck(
        "Marks",
        "fail",
        `Required marks: ${scholarship.minMarksPercentage}%`
      );
    } else {
      addCheck("Marks", "pass", "Academic marks requirement satisfied");
    }
  }

  // Maximum annual family income
  if (scholarship.maxFamilyIncome != null) {
    if (student.annualFamilyIncome == null) {
      addCheck("Income", "unknown", "Family income information is missing");
    } else if (
      student.annualFamilyIncome > scholarship.maxFamilyIncome
    ) {
      addCheck(
        "Income",
        "fail",
        `Maximum annual income allowed: ₹${scholarship.maxFamilyIncome}`
      );
    } else {
      addCheck("Income", "pass", "Family income requirement satisfied");
    }
  }

  // Deadline
  if (scholarship.deadline) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const deadline = new Date(scholarship.deadline);
    deadline.setHours(0, 0, 0, 0);

    if (deadline < today) {
      addCheck("Deadline", "fail", "Application deadline has passed");
    } else {
      addCheck("Deadline", "pass", "Application deadline has not passed");
    }
  }

  const failed = checks.some(check => check.status === "fail");
  const unknown = checks.some(check => check.status === "unknown");

  let status = "eligible";

  if (failed) {
    status = "not_eligible";
  } else if (unknown) {
    status = "needs_information";
  }

  return {
    status,
    checks,
    reasons: checks.map(check => check.reason)
  };
}


// GET: Generate scholarship recommendations
router.get("/", async (req, res) => {
  try {
    const student = await StudentProfile.findOne({
      userId: req.userId
    });

    if (!student) {
      return res.status(404).json({
        message: "Please create your student profile first"
      });
    }

    const scholarships = await Scholarship.find({
      isActive: true
    });

    const eligible = [];
    const needsInformation = [];
    const notEligible = [];

    for (const scholarship of scholarships) {
      const result = checkEligibility(student, scholarship);

      const item = {
        scholarship,
        eligibility: result
      };

      if (result.status === "eligible") {
        eligible.push(item);
      } else if (result.status === "needs_information") {
        needsInformation.push(item);
      } else {
        notEligible.push(item);
      }
    }

    // Send only eligible scholarships to the AI ranking service
    let ranked = [];

    if (eligible.length > 0) {
      const aiResponse = await fetch(
        `${process.env.AI_SERVICE_URL}/recommend`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            student: {
              educationLevel: student.educationLevel,
              course: student.course,
              state: student.state,
              district: student.district,
              category: student.category,
              marksPercentage: student.marksPercentage
            },
            scholarships: eligible.map(item => ({
              id: item.scholarship._id.toString(),
              title: item.scholarship.title,
              description: item.scholarship.description,
              provider: item.scholarship.provider,
              educationLevels: item.scholarship.educationLevels,
              eligibleStates: item.scholarship.eligibleStates
            }))
          })
        }
      );

      if (!aiResponse.ok) {
        throw new Error("AI recommendation service returned an error");
      }

      const aiData = await aiResponse.json();

      const scoreMap = new Map(
        aiData.recommendations.map(item => [
          item.id,
          item.semanticScore
        ])
      );

      ranked = eligible
        .map(item => ({
          ...item,
          matchScore: scoreMap.get(
            item.scholarship._id.toString()
          ) ?? 0
        }))
        .sort((a, b) => b.matchScore - a.matchScore);
    }

    const formatItem = item => ({
      id: item.scholarship._id,
      title: item.scholarship.title,
      provider: item.scholarship.provider,
      description: item.scholarship.description,
      deadline: item.scholarship.deadline,
      applicationUrl: item.scholarship.applicationUrl,
      sourceUrl: item.scholarship.sourceUrl,
      matchScore: item.matchScore ?? null,
      eligibilityStatus: item.eligibility.status,
      reasons: item.eligibility.reasons,
      checks: item.eligibility.checks
    });

    res.json({
      message: "Scholarship recommendations generated",
      summary: {
        eligible: ranked.length,
        needsInformation: needsInformation.length,
        notEligible: notEligible.length
      },
      recommendations: ranked.map(formatItem),
      needsInformation: needsInformation.map(formatItem),
      notEligible: notEligible.map(formatItem)
    });

  } catch (error) {
    console.error("Recommendation error:", error.message);

    res.status(500).json({
      message: "Unable to generate recommendations. Check the AI service."
    });
  }
});

export default router;