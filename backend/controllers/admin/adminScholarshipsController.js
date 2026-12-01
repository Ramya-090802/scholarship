import Scholarship from "../../models/Scholarship.js";
import Application from "../../models/Application.js";
import { recordAudit } from "../../services/audit.js";
import { parsePagination, paginateResponse, formatError } from "../../utils/pagination.js";
import { sanitizeString } from "../../utils/validation.js";

/**
 * Super Admin Scholarships Controller
 * Manages official scholarship catalogs, catalog ingestion pipeline, approval status, and rule criteria.
 */
export const adminScholarshipsController = {
  /**
   * GET /api/admin/scholarships
   * Lists all catalog scholarships with enrolled applicant counts
   */
  async getScholarships(req, res) {
    try {
      const { page, limit, skip } = parsePagination(req.query, 50, 100);
      const { status, search } = req.query;

      const filter = { status: { $ne: "archived" } };
      if (status && status !== "all") {
        if (status === "active" || status === "published") {
          filter.status = "published";
        } else if (status === "inactive" || status === "draft") {
          filter.status = { $in: ["draft", "closed", "rejected", "pending"] };
        } else {
          filter.status = status;
        }
      }

      if (search && search.trim()) {
        const sanitized = sanitizeString(search.trim());
        filter.$or = [
          { title: { $regex: sanitized, $options: "i" } },
          { provider: { $regex: sanitized, $options: "i" } },
        ];
      }

      const [scholarships, total] = await Promise.all([
        Scholarship.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Scholarship.countDocuments(filter),
      ]);

      // Enrich with real applicant counts from Application collection
      const enriched = await Promise.all(
        scholarships.map(async (s) => {
          const count = await Application.countDocuments({
            scholarshipId: s._id,
          });
          return {
            _id: s._id,
            id: s._id,
            title: s.title,
            provider: s.provider || "Verified Organization",
            description: s.description || "",
            amount: s.amount ? `₹${s.amount.toLocaleString("en-IN")}` : "Variable Grant",
            rawAmount: s.amount || 50000,
            deadline: s.deadline ? new Date(s.deadline).toISOString().split("T")[0] : "Open",
            status: s.status || "published",
            isActive: s.status === "published" || s.status === "active",
            applicants: count,
            applicationsCount: count,
            educationLevels: s.educationLevels || [],
            eligibleStates: s.eligibleStates || [],
            eligibleCategories: s.eligibleCategories || [],
            minMarksPercentage: s.minMarksPercentage || 0,
            maxFamilyIncome: s.maxFamilyIncome || 0,
            rules: s.rules || null,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
          };
        })
      );

      const paginated = paginateResponse(enriched, total, page, limit);

      return res.json({
        ok: true,
        ...paginated,
        scholarships: enriched,
        items: enriched,
      });
    } catch (err) {
      console.error("Get scholarships error:", err);
      return res.status(500).json(formatError("Failed to fetch scholarships.", "scholarships_fetch_failed"));
    }
  },

  /**
   * POST /api/admin/scholarships/:id/approve or /publish
   * Publishes and activates a scholarship in the catalog
   */
  async approveScholarship(req, res) {
    try {
      const scholarship = await Scholarship.findByIdAndUpdate(
        req.params.id,
        { status: "published" },
        { new: true }
      ).lean();

      if (!scholarship) {
        return res.status(404).json(formatError("Scholarship not found.", "scholarship_not_found"));
      }

      await recordAudit({
        actorId: req.user._id,
        action: "scholarship.publish",
        targetType: "Scholarship",
        targetId: scholarship._id,
        details: { title: scholarship.title, status: "published" },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Scholarship "${scholarship.title}" is now active and published to student discovery.`,
        scholarship,
      });
    } catch (err) {
      console.error("Approve scholarship error:", err);
      return res.status(500).json(formatError("Failed to approve scholarship.", "scholarship_approve_failed"));
    }
  },

  /**
   * POST /api/admin/scholarships/:id/unpublish or /reject
   * Unpublishes a scholarship from student discovery
   */
  async unpublishScholarship(req, res) {
    try {
      const scholarship = await Scholarship.findByIdAndUpdate(
        req.params.id,
        { status: "closed" },
        { new: true }
      ).lean();

      if (!scholarship) {
        return res.status(404).json(formatError("Scholarship not found.", "scholarship_not_found"));
      }

      await recordAudit({
        actorId: req.user._id,
        action: "scholarship.unpublish",
        targetType: "Scholarship",
        targetId: scholarship._id,
        details: { title: scholarship.title, status: "closed" },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Scholarship "${scholarship.title}" unpublished and set to inactive.`,
        scholarship,
      });
    } catch (err) {
      console.error("Unpublish scholarship error:", err);
      return res.status(500).json(formatError("Failed to unpublish scholarship.", "scholarship_unpublish_failed"));
    }
  },

  /**
   * POST /api/admin/scholarships/import
   * Bulk catalog ingestion from CSV or JSON payload
   */
  async importScholarships(req, res) {
    try {
      const { jsonData, csvData } = req.body;
      let records = [];

      if (jsonData) {
        records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
        if (!Array.isArray(records)) records = [records];
      } else if (csvData) {
        const lines = csvData.trim().split(/\r?\n/);
        if (lines.length < 2) {
          return res.status(400).json(formatError("CSV must include a header and at least one data row.", "invalid_csv"));
        }
        const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
        for (let i = 1; i < lines.length; i++) {
          if (!lines[i].trim()) continue;
          const vals = lines[i].split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
          const row = {};
          headers.forEach((h, idx) => {
            row[h] = vals[idx] !== undefined ? vals[idx] : "";
          });
          records.push(row);
        }
      } else {
        return res.status(400).json(formatError("Either jsonData or csvData must be provided.", "missing_payload"));
      }

      const imported = [];
      for (const item of records) {
        const title = item.title || item.schemeTitle || item.name;
        if (!title) continue;

        const amount = Number(item.amount || item.grantAmount || item.grantValue || 50000);
        const deadline = item.deadline ? new Date(item.deadline) : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

        const newSch = await Scholarship.create({
          title,
          provider: item.provider || item.sponsor || "Government / Trust",
          description: item.description || `Merit scholarship for eligible candidates. ${title}`,
          amount: isNaN(amount) ? 50000 : amount,
          amountPeriod: item.amountPeriod || "year",
          deadline,
          status: "published",
          educationLevels: item.educationLevel ? [item.educationLevel.toLowerCase()] : ["undergraduate"],
          eligibleStates: item.state ? [item.state] : ["All India"],
          eligibleCategories: item.category ? [item.category] : ["General", "OBC", "SC", "ST"],
          maxFamilyIncome: Number(item.incomeLimit || item.maxFamilyIncome || 500000),
          minMarksPercentage: Number(item.minMarks || item.minMarksPercentage || 60),
          createdBy: req.user._id,
        });

        imported.push(newSch);
      }

      await recordAudit({
        actorId: req.user._id,
        action: "scholarship.bulk_import",
        targetType: "Scholarship",
        targetId: null,
        details: { count: imported.length },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Successfully ingested ${imported.length} scholarships into active catalog.`,
        count: imported.length,
        items: imported,
      });
    } catch (err) {
      console.error("Import scholarships error:", err);
      return res.status(500).json(formatError(err.message || "Bulk import failed.", "import_failed"));
    }
  },

  /**
   * POST /api/admin/scholarships/:id/review
   */
  async reviewScholarship(req, res) {
    try {
      const { decision } = req.body;
      const status = decision === "approved" || decision === "approve" ? "published" : "rejected";
      const scholarship = await Scholarship.findByIdAndUpdate(req.params.id, { status }, { new: true });
      return res.json({ ok: true, scholarship });
    } catch (err) {
      return res.status(500).json(formatError("Review scholarship failed.", "review_failed"));
    }
  },

  /**
   * DELETE /api/admin/scholarships/:id
   * Permanently delete or archive a scholarship from the catalog
   */
  async deleteScholarship(req, res) {
    try {
      const scholarship = await Scholarship.findById(req.params.id);
      if (!scholarship) {
        return res.status(404).json(formatError("Scholarship not found.", "scholarship_not_found"));
      }

      // Check if there are enrolled applications
      const applicationCount = await Application.countDocuments({ scholarshipId: scholarship._id });
      if (applicationCount > 0) {
        scholarship.status = "archived";
        await scholarship.save();
      } else {
        await Scholarship.deleteOne({ _id: scholarship._id });
      }

      await recordAudit({
        actorId: req.user?._id || null,
        action: "scholarship.delete",
        targetType: "Scholarship",
        targetId: scholarship._id,
        details: { title: scholarship.title, hadApplications: applicationCount > 0 },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Scholarship "${scholarship.title}" successfully removed.`,
      });
    } catch (err) {
      console.error("Delete scholarship error:", err);
      return res.status(500).json(formatError("Failed to delete scholarship.", "delete_failed"));
    }
  },
};

export default adminScholarshipsController;
