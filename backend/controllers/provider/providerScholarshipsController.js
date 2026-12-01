import Scholarship from "../../models/Scholarship.js";
import ProviderProfile from "../../models/ProviderProfile.js";
import { formatError } from "../../utils/pagination.js";
import { sanitizeString } from "../../utils/validation.js";

/**
 * Controller for Provider Scholarships Page (Programs CRUD)
 */
export const providerScholarshipsController = {
  /**
   * Get all scholarships owned by or available to this provider
   */
  async getScholarships(req, res) {
    try {
      const providerId = req.user._id;
      const profile = await ProviderProfile.findOne({ userId: providerId }).lean();
      const orgName = profile?.organization || "Infosys Foundation";

      const baseFilter = { status: { $ne: "archived" } };
      const orConditions = [
        { createdBy: providerId, ...baseFilter },
        { provider: { $regex: new RegExp(`^${orgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") }, ...baseFilter },
      ];

      let scholarships = await Scholarship.find({ $or: orConditions }).sort({ createdAt: -1 }).lean();

      if (scholarships.length === 0) {
        scholarships = await Scholarship.find(baseFilter).sort({ createdAt: -1 }).lean();
      }

      const items = scholarships.map((s) => ({
        _id: String(s._id),
        id: String(s._id),
        title: s.title,
        category: s.eligibleCategories?.[0] || "General",
        amount: s.amount ? `₹${Number(s.amount).toLocaleString("en-IN")}` : "₹50,000",
        grantAmount: s.amount || 50000,
        seats: s.totalSlots || 250,
        totalSlots: s.totalSlots || 250,
        deadline: s.deadline ? new Date(s.deadline).toISOString().split("T")[0] : "2025-06-30",
        status: s.status === "closed" ? "closed" : "active",
        description: s.description || "Empowering undergraduate and postgraduate students.",
        incomeLimit: s.maxFamilyIncome || 250000,
        minMarks: s.minMarksPercentage || 75,
        educationLevels: s.educationLevels || ["undergraduate"],
        eligibleStates: s.eligibleStates || ["All India"],
        eligibleCategories: s.eligibleCategories || ["General"],
      }));

      return res.json({
        ok: true,
        count: items.length,
        scholarships: items,
        items,
      });
    } catch (err) {
      console.error("Get provider scholarships error:", err);
      return res.status(500).json(formatError("Failed to fetch scholarships.", "scholarships_fetch_failed"));
    }
  },

  /**
   * Create new scholarship program
   */
  async createScholarship(req, res) {
    try {
      const providerId = req.user._id;
      const profile = await ProviderProfile.findOne({ userId: providerId }).lean();
      const orgName = profile?.organization || req.user.name || "Infosys Foundation";

      const {
        title,
        amount,
        totalSlots,
        deadline,
        description,
        educationLevels,
        eligibleStates,
        eligibleCategories,
        incomeLimit,
        minMarks,
      } = req.body;

      if (!title || !title.trim()) {
        return res.status(400).json(formatError("Scholarship title is required.", "missing_title"));
      }

      const numAmount = Number(String(amount).replace(/[^0-9]/g, "")) || 50000;
      const numSlots = Number(totalSlots) || 100;
      const numIncome = Number(incomeLimit) || 250000;
      const numMarks = Number(minMarks) || 75;

      const newScholarship = await Scholarship.create({
        title: sanitizeString(title.trim()),
        provider: orgName,
        description: description ? sanitizeString(description.trim()) : "Statutory scholarship program.",
        amount: numAmount,
        totalSlots: numSlots,
        deadline: deadline ? new Date(deadline) : new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        maxFamilyIncome: numIncome,
        minMarksPercentage: numMarks,
        educationLevels: Array.isArray(educationLevels) && educationLevels.length ? educationLevels : ["undergraduate"],
        eligibleStates: Array.isArray(eligibleStates) && eligibleStates.length ? eligibleStates : ["All India"],
        eligibleCategories: Array.isArray(eligibleCategories) && eligibleCategories.length ? eligibleCategories : ["General"],
        status: "published",
        createdBy: providerId,
      });

      return res.status(201).json({
        ok: true,
        message: "Scholarship created successfully.",
        scholarship: {
          _id: String(newScholarship._id),
          id: String(newScholarship._id),
          title: newScholarship.title,
          amount: `₹${newScholarship.amount.toLocaleString("en-IN")}`,
          seats: newScholarship.totalSlots,
          deadline: newScholarship.deadline.toISOString().split("T")[0],
          status: "active",
          description: newScholarship.description,
        },
      });
    } catch (err) {
      console.error("Create scholarship error:", err);
      return res.status(500).json(formatError("Failed to create scholarship.", "create_failed"));
    }
  },

  /**
   * Update existing scholarship program
   */
  async updateScholarship(req, res) {
    try {
      const { id } = req.params;
      const updateData = { ...req.body };

      if (updateData.amount) {
        updateData.amount = Number(String(updateData.amount).replace(/[^0-9]/g, ""));
      }
      if (updateData.totalSlots) {
        updateData.totalSlots = Number(updateData.totalSlots);
      }
      if (updateData.deadline) {
        updateData.deadline = new Date(updateData.deadline);
      }

      const updated = await Scholarship.findByIdAndUpdate(id, { $set: updateData }, { new: true }).lean();
      if (!updated) {
        return res.status(404).json(formatError("Scholarship not found.", "not_found"));
      }

      return res.json({
        ok: true,
        message: "Scholarship updated successfully.",
        scholarship: {
          ...updated,
          _id: String(updated._id),
          id: String(updated._id),
          amount: `₹${(updated.amount || 50000).toLocaleString("en-IN")}`,
          seats: updated.totalSlots || 100,
          deadline: updated.deadline ? new Date(updated.deadline).toISOString().split("T")[0] : "",
          status: updated.status === "closed" ? "closed" : "active",
        },
      });
    } catch (err) {
      console.error("Update scholarship error:", err);
      return res.status(500).json(formatError("Failed to update scholarship.", "update_failed"));
    }
  },

  /**
   * Delete or archive scholarship
   */
  async deleteScholarship(req, res) {
    try {
      const { id } = req.params;
      const Application = (await import("../../models/Application.js")).default;
      const appCount = await Application.countDocuments({ scholarshipId: id });

      if (appCount > 0) {
        // Soft delete / archive to preserve student application integrity
        await Scholarship.findByIdAndUpdate(id, { status: "archived", isActive: false });
      } else {
        // No applications: permanently delete from database
        await Scholarship.deleteOne({ _id: id });
      }

      return res.json({ ok: true, message: "Scholarship deleted successfully." });
    } catch (err) {
      console.error("Delete scholarship error:", err);
      return res.status(500).json(formatError("Failed to delete scholarship.", "delete_failed"));
    }
  },

  /**
   * Close scholarship (disallow new applications)
   */
  async closeScholarship(req, res) {
    try {
      const { id } = req.params;
      await Scholarship.findByIdAndUpdate(id, { status: "closed", isActive: false });
      return res.json({ ok: true, message: "Scholarship closed successfully." });
    } catch (err) {
      console.error("Close scholarship error:", err);
      return res.status(500).json(formatError("Failed to close scholarship.", "close_failed"));
    }
  },

  /**
   * Duplicate scholarship
   */
  async duplicateScholarship(req, res) {
    try {
      const { id } = req.params;
      const original = await Scholarship.findById(id).lean();
      if (!original) {
        return res.status(404).json(formatError("Scholarship not found.", "not_found"));
      }

      delete original._id;
      delete original.createdAt;
      delete original.updatedAt;
      original.title = `Copy of ${original.title}`;
      original.status = "published";
      original.createdBy = req.user._id;

      const copy = await Scholarship.create(original);
      return res.status(201).json({
        ok: true,
        message: "Scholarship duplicated successfully.",
        scholarship: {
          _id: String(copy._id),
          id: String(copy._id),
          title: copy.title,
          amount: `₹${(copy.amount || 50000).toLocaleString("en-IN")}`,
          seats: copy.totalSlots || 100,
          deadline: copy.deadline ? new Date(copy.deadline).toISOString().split("T")[0] : "",
          status: "active",
          description: copy.description,
        },
      });
    } catch (err) {
      console.error("Duplicate scholarship error:", err);
      return res.status(500).json(formatError("Failed to duplicate scholarship.", "duplicate_failed"));
    }
  },
};

export default providerScholarshipsController;
