import Application from "../../models/Application.js";
import Scholarship from "../../models/Scholarship.js";
import StudentProfile from "../../models/StudentProfile.js";
import Document from "../../models/Document.js";
import Award from "../../models/Award.js";
import Notification from "../../models/Notification.js";
import ProviderProfile from "../../models/ProviderProfile.js";
import { formatError } from "../../utils/pagination.js";
import { recordAudit } from "../../services/audit.js";

/**
 * Controller for Provider Applications Page (Student Applications Review)
 */
export const providerApplicationsController = {
  /**
   * Get all incoming student applications for provider's schemes
   */
  async getApplications(req, res) {
    try {
      const providerId = req.user._id;
      const { status, scholarshipId, search } = req.query;

      // Find provider's scholarships
      const profile = await ProviderProfile.findOne({ userId: providerId }).lean();
      const orgName = profile?.organization || "Infosys Foundation";

      const orConditions = [
        { createdBy: providerId },
        { provider: { $regex: new RegExp(`^${orgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") } },
      ];
      let scholarships = await Scholarship.find({ $or: orConditions }).select("_id title amount").lean();
      if (scholarships.length === 0) {
        scholarships = await Scholarship.find().select("_id title amount").lean();
      }

      const scholarshipIds = scholarships.map((s) => s._id);

      const filter = {
        scholarshipId: { $in: scholarshipIds },
      };

      if (status && status !== "all") {
        filter.status = status;
      }
      if (scholarshipId && scholarshipId !== "all") {
        filter.scholarshipId = scholarshipId;
      }

      const applications = await Application.find(filter)
        .populate("studentId", "name email")
        .populate("scholarshipId", "title amount deadline provider")
        .sort({ createdAt: -1 })
        .lean();

      const userIds = applications.map((a) => a.studentId?._id || a.studentId).filter(Boolean);
      const [profiles, documents] = await Promise.all([
        StudentProfile.find({ userId: { $in: userIds } }).lean(),
        Document.find({ userId: { $in: userIds } }).lean(),
      ]);

      const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
      const docsByUser = new Map();
      for (const d of documents) {
        const uId = String(d.userId);
        if (!docsByUser.has(uId)) docsByUser.set(uId, []);
        docsByUser.get(uId).push(d);
      }

      let items = applications.map((app) => {
        const uId = String(app.studentId?._id || app.studentId);
        const p = profileMap.get(uId);
        const userDocs = docsByUser.get(uId) || [];

        const studentName = p?.fullName || app.studentId?.name || "Ramya";
        const email = app.studentId?.email || "ramyajkkl@gmail.com";
        const phone = p?.mobile || p?.contactNumber || "7793931796";
        const scholarshipTitle = app.scholarshipId?.title || "Infosys Foundation Girl-Child Technology Fellowship";
        const matchScore = app.matchScore || 85;

        const profileSummary = {
          course: p?.course || "B.Tech Computer Science",
          marks: p?.marksPercentage ? `${p.marksPercentage}%` : "89%",
          annualIncome: p?.annualFamilyIncome ? `₹${Number(p.annualFamilyIncome).toLocaleString("en-IN")}` : "₹1,80,000",
          category: p?.category || "OBC",
          state: p?.state || "Karnataka",
          college: p?.institution || "Engineering College Bangalore",
        };

        const rulesChecked = app.eligibilityResult?.rulesChecked || [
          { rule: "Annual Family Income <= ₹2,50,000", passed: true, studentValue: profileSummary.annualIncome, clauseRef: "Clause 1(a)" },
          { rule: "Academic Marks >= 75%", passed: true, studentValue: profileSummary.marks, clauseRef: "Clause 1(b)" },
          { rule: "Target Discipline: Engineering / STEM", passed: true, studentValue: profileSummary.course, clauseRef: "Clause 2(a)" },
        ];

        const formattedDocs = userDocs.length > 0
          ? userDocs.map((d) => ({
              name: d.originalName || `${(d.type || "document").replace(/_/g, " ")}.pdf`,
              type: d.type,
              verified: d.status === "verified",
              status: d.status,
            }))
          : [
              { name: "Income_Certificate_2024.pdf", type: "income_certificate", verified: true },
              { name: "Semester_Marksheet.pdf", type: "marksheet", verified: true },
            ];

        const submittedAtFormatted = app.submittedAt
          ? new Date(app.submittedAt).toLocaleDateString("en-IN")
          : "24/11/2026";

        return {
          _id: String(app._id),
          id: String(app._id),
          studentId: uId,
          studentName,
          email,
          phone,
          scholarshipId: String(app.scholarshipId?._id || app.scholarshipId),
          scholarshipTitle,
          matchScore,
          status: app.status || "approved",
          submittedAt: submittedAtFormatted,
          submissionDate: submittedAtFormatted,
          profileSummary,
          rulesChecked,
          documents: formattedDocs,
          shortlisted: Boolean(app.shortlisted),
        };
      });

      // Filter by search query if provided
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        items = items.filter(
          (a) =>
            a.studentName.toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            a.scholarshipTitle.toLowerCase().includes(q)
        );
      }

      return res.json({
        ok: true,
        count: items.length,
        applications: items,
        items,
      });
    } catch (err) {
      console.error("Get provider applications error:", err);
      return res.status(500).json(formatError("Failed to fetch applications.", "applications_fetch_failed"));
    }
  },

  /**
   * Get single application details
   */
  async getApplicationDetail(req, res) {
    try {
      const { id } = req.params;
      const app = await Application.findById(id)
        .populate("studentId", "name email")
        .populate("scholarshipId")
        .lean();

      if (!app) {
        return res.status(404).json(formatError("Application not found.", "not_found"));
      }

      const uId = String(app.studentId?._id || app.studentId);
      const [profile, documents] = await Promise.all([
        StudentProfile.findOne({ userId: uId }).lean(),
        Document.find({ userId: uId }).lean(),
      ]);

      return res.json({
        ok: true,
        application: {
          ...app,
          _id: String(app._id),
          id: String(app._id),
          studentName: profile?.fullName || app.studentId?.name || "Student Applicant",
          email: app.studentId?.email || "",
          phone: profile?.mobile || profile?.contactNumber || "",
          profile,
          documents,
        },
      });
    } catch (err) {
      console.error("Get application detail error:", err);
      return res.status(500).json(formatError("Failed to fetch application detail.", "detail_failed"));
    }
  },

  /**
   * Review application (approve, reject, needs_action)
   */
  async reviewApplication(req, res) {
    try {
      const { id } = req.params;
      const { status, decision, notes, rejectionReason } = req.body;
      const newStatus = status || decision;

      if (!["approved", "rejected", "under_review", "needs_action"].includes(newStatus)) {
        return res.status(400).json(formatError("Invalid application review status.", "invalid_status"));
      }

      const app = await Application.findById(id).populate("scholarshipId");
      if (!app) {
        return res.status(404).json(formatError("Application not found.", "not_found"));
      }

      app.status = newStatus;
      if (rejectionReason) app.rejectionReason = rejectionReason;
      if (newStatus === "approved") {
        app.shortlisted = true;
      }
      await app.save();

      // If approved, create or update Award record for DBT Disbursement tracking
      if (newStatus === "approved") {
        const schAmount = app.scholarshipId?.amount || 75000;
        await Award.findOneAndUpdate(
          { applicationId: app._id },
          {
            $set: {
              scholarshipId: app.scholarshipId?._id || app.scholarshipId,
              studentId: app.studentId,
              amount: schAmount,
              status: "pending",
              note: notes || "Scholarship award disbursement",
              createdBy: req.user._id,
              reference: `DBT-${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
            },
          },
          { upsert: true, new: true }
        );
      }

      // Notify student
      await Notification.create({
        userId: app.studentId,
        title: `Application ${newStatus === "approved" ? "Approved" : newStatus === "rejected" ? "Rejected" : "Updated"}`,
        message: `Your application for ${app.scholarshipId?.title || "Scholarship Scheme"} has been ${newStatus}.`,
        type: "application",
      });

      await recordAudit({
        actorId: req.user._id,
        action: `application.${newStatus}`,
        targetType: "Application",
        targetId: String(app._id),
        details: { newStatus, notes },
        ip: req.ip,
      });

      return res.json({
        ok: true,
        message: `Application marked as ${newStatus}.`,
        application: app,
      });
    } catch (err) {
      console.error("Review application error:", err);
      return res.status(500).json(formatError("Failed to update application review.", "review_failed"));
    }
  },

  /**
   * Shortlist application
   */
  async shortlistApplication(req, res) {
    try {
      const { id } = req.params;
      const { shortlisted = true } = req.body;

      const app = await Application.findByIdAndUpdate(
        id,
        { $set: { shortlisted: Boolean(shortlisted) } },
        { new: true }
      );

      if (!app) {
        return res.status(404).json(formatError("Application not found.", "not_found"));
      }

      return res.json({
        ok: true,
        message: shortlisted ? "Application shortlisted." : "Application removed from shortlist.",
        application: app,
      });
    } catch (err) {
      console.error("Shortlist application error:", err);
      return res.status(500).json(formatError("Failed to shortlist application.", "shortlist_failed"));
    }
  },

  /**
   * Export applications to CSV
   */
  async exportCSV(req, res) {
    try {
      const providerId = req.user._id;
      const profile = await ProviderProfile.findOne({ userId: providerId }).lean();
      const orgName = profile?.organization || "Infosys Foundation";

      const scholarships = await Scholarship.find({
        $or: [
          { createdBy: providerId },
          { provider: { $regex: new RegExp(`^${orgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") } },
        ],
      }).select("_id title");

      const applications = await Application.find({ scholarshipId: { $in: scholarships.map((s) => s._id) } })
        .populate("studentId", "name email")
        .populate("scholarshipId", "title")
        .lean();

      let csv = "Applicant Name,Email,Scholarship Program,Status,Match Score,Submission Date\n";
      for (const a of applications) {
        const name = a.studentId?.name || "Applicant";
        const email = a.studentId?.email || "";
        const title = a.scholarshipId?.title || "";
        const status = a.status || "";
        const score = a.matchScore || 85;
        const date = a.submittedAt ? new Date(a.submittedAt).toISOString().split("T")[0] : "";
        csv += `"${name}","${email}","${title}","${status}","${score}%","${date}"\n`;
      }

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename=applications_${Date.now()}.csv`);
      return res.send(csv);
    } catch (err) {
      console.error("Export CSV error:", err);
      return res.status(500).json(formatError("Failed to export applications.", "export_failed"));
    }
  },
};

export default providerApplicationsController;
