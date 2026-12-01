import mongoose from "mongoose";
import User from "../../models/User.js";
import StudentProfile from "../../models/StudentProfile.js";
import Scholarship from "../../models/Scholarship.js";
import Application from "../../models/Application.js";
import Document from "../../models/Document.js";
import Notification from "../../models/Notification.js";
import SavedScholarship from "../../models/SavedScholarship.js";
import { calculateCompletion } from "../../services/profile.js";
import { evaluate as evaluateRules } from "../../services/ruleEngine.js";
import { getDaysLeft } from "../../utils/timezone.js";

// 30-second in-memory dashboard cache
export const studentDashboardCache = new Map();

export function invalidateStudentCache(userId) {
  if (userId) {
    studentDashboardCache.delete(String(userId));
  }
}

/**
 * Controller for Student Overview Page
 */
export const studentOverviewController = {
  /**
   * GET /api/student/dashboard & /api/student/overview
   * Returns complete overview snapshot: profile completion, counters, recommendations, notifications
   */
  async getOverview(req, res) {
    res.set("Cache-Control", "private, no-store");
    const userId = String(req.userId || req.user?._id);
    const now = Date.now();

    // Check cache
    const cached = studentDashboardCache.get(userId);
    if (cached && now - cached.timestamp < 30 * 1000) {
      return res.json(cached.data);
    }

    try {
      const [user, profile, userDocs, userApps, savedRecords, unreadNotifCount, recentNotifs] =
        await Promise.all([
          User.findById(userId).select("name email emailVerified avatarUrl").lean(),
          StudentProfile.findOne({ userId }).lean(),
          Document.find({ $or: [{ userId }, { studentId: userId }] }).sort({ createdAt: -1 }).lean(),
          Application.find({ $or: [{ studentId: userId }, { userId }] }).lean(),
          SavedScholarship.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
          Notification.countDocuments({ userId, read: false }),
          Notification.find({ userId }).sort({ createdAt: -1 }).limit(5).lean(),
        ]);

      const userName = user?.name || profile?.fullName || "Student";
      const firstName = userName.split(" ")[0] || "Student";

      // 1. Calculate profile completion
      const profileStats = await calculateCompletion(profile, userId, userDocs);
      const completionPercentage = profileStats.completion ?? profileStats.percentage ?? 0;

      // 2. Count applications submitted
      const submittedStatuses = ["submitted", "under_review", "needs_action", "approved", "rejected", "awarded"];
      const applicationsSubmitted = userApps.filter((a) => submittedStatuses.includes(a.status)).length;

      // 3. Map applications by scholarship ID
      const appByScholarship = new Map();
      userApps.forEach((a) => {
        appByScholarship.set(String(a.scholarshipId), {
          id: String(a._id),
          status: a.status,
        });
      });

      const savedSet = new Set(savedRecords.map((s) => String(s.scholarshipId)));

      // 4. Fetch published/active scholarships
      const allScholarships = await Scholarship.find({
        $or: [{ status: "published" }, { isActive: true }],
      }).sort({ deadline: 1 }).lean();

      // Filter out expired
      const validScholarships = allScholarships.filter((s) => {
        if (!s.deadline) return true;
        const days = getDaysLeft(s.deadline);
        return days === null || days >= 0;
      });

      // 5. Evaluate eligibility
      const byStatus = { eligible: 0, almost_eligible: 0, incomplete: 0, not_eligible: 0 };
      const evaluatedList = [];

      for (const s of validScholarships) {
        const evalRes = evaluateRules(s, profile);
        byStatus[evalRes.status] = (byStatus[evalRes.status] || 0) + 1;

        const daysLeft = getDaysLeft(s.deadline);
        const app = appByScholarship.get(String(s._id)) || null;

        evaluatedList.push({
          scholarship: {
            id: String(s._id),
            _id: String(s._id),
            name: s.title,
            title: s.title,
            provider_name: s.provider,
            provider: s.provider,
            description: s.description,
            amount: s.amount || 50000,
            amount_period: s.amountPeriod || "year",
            amountPeriod: s.amountPeriod || "year",
            deadline: s.deadline,
            daysLeft,
            required_documents: s.requiredDocuments || ["marksheet", "income_certificate", "id_proof"],
          },
          status: evalRes.status,
          summary: evalRes.summary,
          conditionsMet: evalRes.conditionsMet,
          matchScore: evalRes.matchScore,
          saved: savedSet.has(String(s._id)),
          application: app,
        });
      }

      const matchedScholarships = (byStatus.eligible || 0) + (byStatus.almost_eligible || 0);

      // 6. Upcoming deadlines (within next 30 days)
      const upcomingDeadlinesList = evaluatedList
        .filter((item) => {
          const days = item.scholarship.daysLeft;
          if (days === null || days < 0 || days > 30) return false;
          const isMatched = item.status === "eligible" || item.status === "almost_eligible";
          const hasActiveApp = item.application && ["draft", "needs_action"].includes(item.application.status);
          return isMatched || hasActiveApp;
        })
        .sort((a, b) => (a.scholarship.daysLeft ?? 999) - (b.scholarship.daysLeft ?? 999));

      const upcomingDeadlines = upcomingDeadlinesList.length;

      // 7. Recommended for you (sort eligible first, then matchScore)
      const recommended = evaluatedList
        .filter((i) => i.status === "eligible" || i.status === "almost_eligible")
        .sort((a, b) => {
          if (a.status === "eligible" && b.status !== "eligible") return -1;
          if (b.status === "eligible" && a.status !== "eligible") return 1;
          return (b.matchScore || 0) - (a.matchScore || 0);
        })
        .slice(0, 6);

      const responseData = {
        user: {
          name: userName,
          firstName,
          email: user?.email || profile?.email || "",
          emailVerified: user?.emailVerified ?? false,
          avatarUrl: user?.avatarUrl || null,
        },
        profile: {
          ...(profile || {}),
          completion: completionPercentage,
          completionPercentage,
          stats: profileStats,
        },
        completion: completionPercentage,
        completionPercentage,
        profileStats,
        stats: {
          matchedScholarships,
          applicationsSubmitted,
          upcomingDeadlines,
          unreadNotifications: unreadNotifCount,
          totalAvailableScholarships: validScholarships.length,
          savedCount: savedRecords.length,
        },
        counters: {
          matchedScholarships,
          applicationsSubmitted,
          upcomingDeadlines,
          unreadNotifications: unreadNotifCount,
        },
        recommended,
        recentNotifications: recentNotifs,
        upcomingDeadlinesList: upcomingDeadlinesList.slice(0, 5),
      };

      // Save to cache
      studentDashboardCache.set(userId, {
        timestamp: now,
        data: responseData,
      });

      return res.json(responseData);
    } catch (err) {
      console.error("Student overview error:", err);
      return res.status(500).json({
        message: "Failed to load student overview.",
        error: err.message,
      });
    }
  },

  /**
   * GET /api/student/counters
   * Fast stat counters for header/sidebar badges
   */
  async getCounters(req, res) {
    res.set("Cache-Control", "private, no-store");
    const userId = String(req.userId || req.user?._id);

    try {
      const cached = studentDashboardCache.get(userId);
      if (cached && Date.now() - cached.timestamp < 30 * 1000) {
        return res.json(cached.data.counters);
      }

      const [userApps, unreadNotifications, savedRecords, profile, allScholarships] =
        await Promise.all([
          Application.find({ $or: [{ studentId: userId }, { userId }] }).lean(),
          Notification.countDocuments({ userId, read: false }),
          SavedScholarship.find({ $or: [{ userId }, { studentId: userId }] }).lean(),
          StudentProfile.findOne({ userId }).lean(),
          Scholarship.find({ $or: [{ status: "published" }, { isActive: true }] }).lean(),
        ]);

      const submittedStatuses = ["submitted", "under_review", "needs_action", "approved", "rejected", "awarded"];
      const applicationsSubmitted = userApps.filter((a) => submittedStatuses.includes(a.status)).length;

      let matchedScholarships = 0;
      let upcomingDeadlines = 0;

      for (const s of allScholarships) {
        const days = getDaysLeft(s.deadline);
        if (days !== null && days < 0) continue;

        const evalRes = evaluateRules(s, profile);
        const isMatched = evalRes.status === "eligible" || evalRes.status === "almost_eligible";
        if (isMatched) matchedScholarships++;

        if (days !== null && days >= 0 && days <= 30 && isMatched) {
          upcomingDeadlines++;
        }
      }

      return res.json({
        matchedScholarships,
        applicationsSubmitted,
        upcomingDeadlines,
        unreadNotifications,
        savedCount: savedRecords.length,
      });
    } catch (err) {
      console.error("Student counters error:", err);
      return res.status(500).json({ message: "Failed to load counters." });
    }
  },
};

export default studentOverviewController;
