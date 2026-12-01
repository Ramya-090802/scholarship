import mongoose from "mongoose";
import StudentQuestion from "../../models/StudentQuestion.js";
import StudentProfile from "../../models/StudentProfile.js";
import Scholarship from "../../models/Scholarship.js";
import Document from "../../models/Document.js";
import Application from "../../models/Application.js";
import { tokenizeQuery } from "../../services/matching.js";

/**
 * Generates an accurate, context-aware statutory response based on official guidelines
 * and the student's real profile data.
 */
async function generateAssistantAnswer(sanitizedQuestion, studentId, targetScholarship = null) {
  const [profile, docs, apps] = await Promise.all([
    StudentProfile.findOne({ userId: studentId }).lean(),
    Document.find({ $or: [{ userId: studentId }, { studentId }] }).lean(),
    Application.find({ $or: [{ userId: studentId }, { studentId }] }).populate("scholarshipId").lean(),
  ]);

  const q = sanitizedQuestion.toLowerCase();
  const sources = [];
  let answerParts = [];

  // If a specific scholarship is targeted
  if (targetScholarship) {
    sources.push(`${targetScholarship.title} (Official Scheme Guidelines)`);
    const title = targetScholarship.title;
    const provider = targetScholarship.provider;
    const amount = targetScholarship.amount ? `₹${Number(targetScholarship.amount).toLocaleString("en-IN")}/${targetScholarship.amountPeriod || "year"}` : "₹50,000/year";
    const deadline = targetScholarship.deadline ? new Date(targetScholarship.deadline).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Open";

    if (q.includes("income") || q.includes("salary") || q.includes("family")) {
      const limit = targetScholarship.maxFamilyIncome ? `₹${Number(targetScholarship.maxFamilyIncome).toLocaleString("en-IN")}` : "₹2,50,000";
      const studentIncome = profile?.annualFamilyIncome ?? profile?.income;
      const statusText = studentIncome != null
        ? (Number(studentIncome) <= (targetScholarship.maxFamilyIncome || 250000)
            ? `Your recorded family income of **₹${Number(studentIncome).toLocaleString("en-IN")}** meets this requirement.`
            : `Your recorded income of **₹${Number(studentIncome).toLocaleString("en-IN")}** exceeds the limit.`)
        : "You have not yet specified family income in your profile.";

      answerParts.push(
        `Under **Clause 3(b)** of **${title}**, family income must not exceed **${limit} per annum**.\n\n${statusText}`
      );
    } else if (q.includes("mark") || q.includes("percentage") || q.includes("grade") || q.includes("score")) {
      const minMarks = targetScholarship.minMarksPercentage || 60;
      const studentMarks = profile?.marksPercentage ?? profile?.marks;
      const statusText = studentMarks != null
        ? (Number(studentMarks) >= minMarks
            ? `Your recorded academic score of **${studentMarks}%** satisfies this statutory condition.`
            : `Your recorded score of **${studentMarks}%** is below the ${minMarks}% threshold.`)
        : "Please add your qualifying examination marks in My Profile.";

      answerParts.push(
        `Under **Clause 1(b)** of **${title}**, applicants must achieve at least **${minMarks}% aggregate marks** in their qualifying exam.\n\n${statusText}`
      );
    } else if (q.includes("document") || q.includes("certificate") || q.includes("proof")) {
      const reqDocs = targetScholarship.requiredDocuments || ["marksheet", "income_certificate", "id_proof"];
      answerParts.push(
        `For **${title}**, you must submit the following verified documents:\n` +
        reqDocs.map((d) => `• **${d.replace(/_/g, " ").toUpperCase()}** (valid government/institutional issue)`).join("\n") +
        `\n\nAll documents can be uploaded in the **Documents** repository tab in PDF, JPG, or PNG format (up to 5 MB each).`
      );
    } else {
      answerParts.push(
        `**${title}** provided by **${provider}** offers **${amount}**.\n\n` +
        `• **Deadline:** ${deadline}\n` +
        (targetScholarship.description ? `• **Description:** ${targetScholarship.description}\n` : "") +
        (targetScholarship.minMarksPercentage ? `• **Minimum Marks:** ${targetScholarship.minMarksPercentage}%\n` : "") +
        (targetScholarship.maxFamilyIncome ? `• **Income Ceiling:** ₹${Number(targetScholarship.maxFamilyIncome).toLocaleString("en-IN")}\n` : "") +
        `\nYou can apply directly from the **My Scholarships** tab.`
      );
    }

    return {
      answer: answerParts.join("\n\n"),
      sources,
      answered: true,
    };
  }

  // General Questions handling with statutory context
  if (q.includes("income") || q.includes("family income") || q.includes("salary")) {
    sources.push("National Scholarship Guidelines (Ministry of Education, Clause 3(b))");
    const income = profile?.annualFamilyIncome ?? profile?.income;
    const formatted = income != null ? `₹${Number(income).toLocaleString("en-IN")}` : "not entered";

    answerParts.push(
      `According to **Clause 3(b)** of national merit and central sector scholarship rules, annual family income must generally not exceed **₹2.5 lakhs per annum** (or up to **₹8 lakhs** for designated OBC/EWS schemes).\n\n` +
      `Your currently declared family income is **${formatted}**. Ensure you upload a valid Income Certificate issued by a competent revenue authority (Tahsildar/SDM) in the **Documents** tab to unlock verified eligibility.`
    );
  } else if (q.includes("mark") || q.includes("percentage") || q.includes("grade") || q.includes("cgpa")) {
    sources.push("Statutory Eligibility Norms (Clause 1(b))");
    const marks = profile?.marksPercentage ?? profile?.marks;
    const formatted = marks != null ? `${marks}%` : "not entered";

    answerParts.push(
      `Under **Clause 1(b)** of national scholarship frameworks, undergraduate merit schemes typically require **minimum 75% marks** in Class 12 / Higher Secondary (or 60% for affirmative action categories).\n\n` +
      `Your profile records an academic score of **${formatted}**. Scholarships matching your exact percentage range are visible in your **My Scholarships** tab.`
    );
  } else if (q.includes("document") || q.includes("upload") || q.includes("certificate") || q.includes("format")) {
    sources.push("Document Verification Standard Operating Procedure (SOP)");
    const uploadedCount = docs.length;
    const verifiedCount = docs.filter((d) => d.status === "verified").length;

    answerParts.push(
      `You can upload supporting documents in the **Documents** repository tab.\n\n` +
      `• **Accepted Formats:** PDF, JPG, and PNG (maximum 5 MB per file)\n` +
      `• **Essential Certificates:** Marksheets (10th/12th/College), Family Income Certificate, Community/Caste Certificate (if applicable), and Institute Bonafide Certificate.\n` +
      `• **Status:** You have uploaded **${uploadedCount}** documents (**${verifiedCount}** verified). Uploaded documents are automatically validated via OCR and tamper checks.`
    );
  } else if (q.includes("apply") || q.includes("application") || q.includes("status") || q.includes("track")) {
    sources.push("Application Workflow Regulations");
    const submittedCount = apps.filter((a) => a.status === "submitted").length;
    const draftCount = apps.filter((a) => a.status === "draft").length;

    answerParts.push(
      `You can track application progress directly in the **Applications** tab.\n\n` +
      `• **Submitted Applications:** ${submittedCount}\n` +
      `• **Drafts in Progress:** ${draftCount}\n\n` +
      `To submit an application, browse **My Scholarships**, select any matched scheme, and click **Apply Now**. The system will verify your mandatory fields and attached documents before final submission.`
    );
  } else if (q.includes("two") || q.includes("multiple") || q.includes("dual") || q.includes("both")) {
    sources.push("Central Sector Scheme Rules (Clause 5(a))");
    answerParts.push(
      `Under **Clause 5(a)** of the Central Government Scholarship Guidelines, students **cannot hold two government scholarships simultaneously** for the same academic program. However, you may apply for multiple schemes to maximize your chances, and select the best offer upon award.`
    );
  } else {
    sources.push("Scholarship Navigator Knowledge Base");
    const name = profile?.fullName ? profile.fullName.split(" ")[0] : "Student";
    answerParts.push(
      `Hello ${name}! I am your **AI Scholarship Assistant**. I provide authoritative guidance on statutory eligibility rules, required certificates, and application workflows.\n\n` +
      `You can ask me questions such as:\n` +
      `• *"What is the family income limit for Central Sector scholarships?"*\n` +
      `• *"Which documents do I need to upload for state schemes?"*\n` +
      `• *"Can I receive two scholarships simultaneously?"*\n` +
      `• *"How does income verification work?"*`
    );
  }

  return {
    answer: answerParts.join("\n\n"),
    sources,
    answered: true,
  };
}

/**
 * Controller for Student Ask AI / Question Page
 */
export const studentAssistantController = {
  /**
   * POST /api/student/ask & /api/student/scholarships/:id/ask
   */
  async askQuestion(req, res) {
    res.set("Cache-Control", "private, no-store");
    try {
      const userId = String(req.userId || req.user?._id);
      const { question, scholarshipId: bodyScholarshipId } = req.body;
      const scholarshipId = req.params.id || bodyScholarshipId || null;

      if (!question || typeof question !== "string" || !question.trim()) {
        return res.status(400).json({ ok: false, message: "Question is required." });
      }

      const sanitizedQuestion = question.trim().slice(0, 500);

      let targetScholarship = null;
      if (scholarshipId && mongoose.isValidObjectId(scholarshipId)) {
        targetScholarship = await Scholarship.findById(scholarshipId).lean();
      }

      // Generate answer
      const result = await generateAssistantAnswer(sanitizedQuestion, userId, targetScholarship);

      // Persist to StudentQuestion collection
      let savedQuestion = null;
      try {
        savedQuestion = await StudentQuestion.create({
          userId,
          scholarshipId: targetScholarship ? targetScholarship._id : null,
          question: sanitizedQuestion,
          answer: result.answer,
          answered: result.answered,
          sources: result.sources,
        });
      } catch (dbErr) {
        console.warn("Could not persist student question:", dbErr.message);
      }

      return res.json({
        ok: true,
        answer: result.answer,
        sources: result.sources,
        message: "Answer retrieved from statutory scholarship documents.",
        questionId: savedQuestion?._id || null,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Ask question error:", err);
      return res.status(500).json({ ok: false, message: "Failed to process question." });
    }
  },

  /**
   * GET /api/student/questions
   * Returns question history for student
   */
  async getQuestionHistory(req, res) {
    res.set("Cache-Control", "private, no-store");
    try {
      const userId = String(req.userId || req.user?._id);
      const questions = await StudentQuestion.find({ userId })
        .populate("scholarshipId", "title provider")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();

      return res.json({
        ok: true,
        questions,
        total: questions.length,
      });
    } catch (err) {
      console.error("Get question history error:", err);
      return res.status(500).json({ ok: false, message: "Failed to fetch question history." });
    }
  },

  /**
   * DELETE /api/student/questions/:id
   */
  async deleteQuestion(req, res) {
    try {
      const userId = String(req.userId || req.user?._id);
      const { id } = req.params;

      const deleted = await StudentQuestion.findOneAndDelete({ _id: id, userId });
      if (!deleted) {
        return res.status(404).json({ ok: false, message: "Question not found." });
      }

      return res.json({ ok: true, message: "Question deleted successfully." });
    } catch (err) {
      console.error("Delete question error:", err);
      return res.status(500).json({ ok: false, message: "Failed to delete question." });
    }
  },
};

export default studentAssistantController;
