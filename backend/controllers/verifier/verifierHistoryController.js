import Document from "../../models/Document.js";
import StudentProfile from "../../models/StudentProfile.js";
import Application from "../../models/Application.js";
import { formatError } from "../../utils/pagination.js";

/**
 * Controller for Reviewed Documents History Page (Verifier History)
 */
export const verifierHistoryController = {
  /**
   * Get all documents reviewed by the current verifier
   */
  async getHistory(req, res) {
    try {
      const verifierId = req.user._id;
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      // Fetch documents reviewed by this verifier (or if none, recent reviewed docs for system audit)
      let docs = await Document.find({
        reviewedBy: verifierId,
        status: { $in: ["verified", "rejected", "reupload_requested"] },
      })
        .populate("userId", "name email")
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean();

      // If this verifier hasn't reviewed any yet, check if there are other reviewed docs
      if (docs.length === 0) {
        docs = await Document.find({
          status: { $in: ["verified", "rejected", "reupload_requested"] },
        })
          .populate("userId", "name email")
          .sort({ updatedAt: -1 })
          .limit(20)
          .lean();
      }

      const userIds = docs.map((d) => d.userId?._id || d.userId).filter(Boolean);
      const [profiles, applications] = await Promise.all([
        StudentProfile.find({ userId: { $in: userIds } }).lean(),
        Application.find({ studentId: { $in: userIds } })
          .populate("scholarshipId", "title")
          .lean(),
      ]);

      const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
      const appMap = new Map(applications.map((a) => [String(a.studentId), a]));

      let doneTodayCount = 0;
      const items = docs.map((d) => {
        const uId = String(d.userId?._id || d.userId);
        const p = profileMap.get(uId);
        const app = appMap.get(uId);

        const isToday = d.updatedAt && new Date(d.updatedAt) >= startOfDay;
        if (isToday) doneTodayCount += 1;

        const decision =
          d.status === "verified"
            ? "approved"
            : d.status === "rejected"
            ? "rejected"
            : d.status === "reupload_requested"
            ? "reupload"
            : d.status;

        const docType = (d.type || "Document").replace(/_/g, " ");
        const studentName = p?.fullName || d.userId?.name || "Student Applicant";
        const docName = d.originalName || `${docType}.pdf`;

        // Format timestamp cleanly
        const decisionDate = d.verifiedAt || d.updatedAt || new Date();
        const timestamp = new Date(decisionDate).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        });

        const fullDate = new Date(decisionDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });

        const reason =
          d.rejectionReason ||
          d.reasonNote ||
          (d.status === "verified"
            ? "Verified statutory parameters and seals."
            : "Reviewed by verification officer.");

        return {
          id: String(d._id),
          _id: String(d._id),
          studentName,
          docName,
          docType,
          scholarship: app?.scholarshipId?.title || "National / State Scholarship Program",
          decision,
          actionTaken: decision,
          timestamp: `${fullDate}, ${timestamp}`,
          time: timestamp,
          reason,
        };
      });

      return res.json({
        ok: true,
        count: items.length,
        doneTodayCount,
        items,
      });
    } catch (err) {
      console.error("Verifier history error:", err);
      return res.status(500).json(formatError("Failed to fetch review history.", "history_failed"));
    }
  },
};

export default verifierHistoryController;
