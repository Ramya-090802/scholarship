import Application from "../../models/Application.js";
import StudentProfile from "../../models/StudentProfile.js";
import Scholarship from "../../models/Scholarship.js";
import Award from "../../models/Award.js";
import ProviderProfile from "../../models/ProviderProfile.js";
import { formatError } from "../../utils/pagination.js";

/**
 * Controller for Provider Shortlisted & Awarded Scholars Page
 */
export const providerShortlistController = {
  /**
   * Get all shortlisted and awarded candidates
   */
  async getShortlisted(req, res) {
    try {
      const providerId = req.user._id;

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

      // Find applications that are approved, awarded, or shortlisted
      const applications = await Application.find({
        scholarshipId: { $in: scholarshipIds },
        $or: [{ status: { $in: ["approved", "awarded"] } }, { shortlisted: true }],
      })
        .populate("studentId", "name email")
        .populate("scholarshipId", "title amount")
        .sort({ updatedAt: -1 })
        .lean();

      const userIds = applications.map((a) => a.studentId?._id || a.studentId).filter(Boolean);
      const [studentProfiles, awards] = await Promise.all([
        StudentProfile.find({ userId: { $in: userIds } }).lean(),
        Award.find({ applicationId: { $in: applications.map((a) => a._id) } }).lean(),
      ]);

      const profileMap = new Map(studentProfiles.map((p) => [String(p.userId), p]));
      const awardMap = new Map(awards.map((w) => [String(w.applicationId), w]));

      const items = applications.map((app) => {
        const uId = String(app.studentId?._id || app.studentId);
        const p = profileMap.get(uId);
        const w = awardMap.get(String(app._id));

        const scholarName = p?.fullName || app.studentId?.name || "Ramya";
        const course = p?.course || "B.Tech Computer Science";
        const email = app.studentId?.email || "ramyajkkl@gmail.com";
        const phone = p?.mobile || p?.contactNumber || "7793931796";
        const scheme = app.scholarshipId?.title || "Infosys Foundation Girl-Child Technology Fellowship";
        const amountNum = w?.amount || app.scholarshipId?.amount || 75000;
        const awardAmount = `₹${Number(amountNum).toLocaleString("en-IN")}`;

        return {
          _id: String(app._id),
          id: String(app._id),
          studentId: uId,
          scholarName,
          scholarshipScheme: scheme,
          awardAmount,
          contactEmail: email,
          contactPhone: phone,
          course,
          status: app.status || "approved",
          disbursementStatus: w?.status || "pending",
        };
      });

      return res.json({
        ok: true,
        count: items.length,
        items,
        shortlisted: items,
      });
    } catch (err) {
      console.error("Get shortlisted scholars error:", err);
      return res.status(500).json(formatError("Failed to fetch shortlisted scholars.", "shortlist_failed"));
    }
  },
};

export default providerShortlistController;
