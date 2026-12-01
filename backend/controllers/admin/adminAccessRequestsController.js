import AccessRequest from "../../models/AccessRequest.js";
import User from "../../models/User.js";
import ProviderProfile from "../../models/ProviderProfile.js";
import { recordAudit } from "../../services/audit.js";
import {
  getMailConfig,
  sendAccessRequestApprovedEmail,
  sendAccessRequestRejectedEmail,
} from "../../src/utils/mail.js";
import { parsePagination, paginateResponse, formatError } from "../../utils/pagination.js";

/**
 * Super Admin Access Requests Controller
 * Manages institutional registration requests for verifier officers and scholarship provider grant managers.
 */
export const adminAccessRequestsController = {
  /**
   * GET /api/admin/access-requests
   * Lists access requests with status and role filtering
   */
  async getAccessRequests(req, res) {
    try {
      const { page, limit, skip } = parsePagination(req.query, 50, 100);
      const filter = {};

      if (req.query.status && req.query.status !== "all") {
        filter.status = req.query.status;
      }
      if (req.query.role && req.query.role !== "all") {
        filter.role = req.query.role;
      }

      const [total, requests] = await Promise.all([
        AccessRequest.countDocuments(filter),
        AccessRequest.find(filter)
          .populate("reviewedBy", "name email")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
      ]);

      const formatted = requests.map((r) => ({
        _id: r._id,
        id: r._id,
        name: r.name,
        email: r.email,
        role: r.role,
        organization: r.organization || "Independent",
        position: r.position || "—",
        message: r.message || "—",
        reason: r.message || "—",
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        reviewedBy: r.reviewedBy?.name || null,
        reviewNote: r.reviewNote || null,
      }));

      const paginated = paginateResponse(formatted, total, page, limit);

      return res.json({
        ok: true,
        ...paginated,
        requests: formatted,
        items: formatted,
      });
    } catch (err) {
      console.error("List access requests error:", err);
      return res.status(500).json(formatError("Failed to fetch access requests.", "access_requests_failed"));
    }
  },

  /**
   * POST /api/admin/access-requests/:id/review
   * Approves or rejects an institutional access request and updates user role
   */
  async reviewAccessRequest(req, res) {
    try {
      let { decision, note } = req.body;
      if (decision === "approve") decision = "approved";
      if (decision === "reject") decision = "rejected";

      if (!["approved", "rejected"].includes(decision)) {
        return res.status(400).json(formatError("Invalid decision parameter. Must be 'approved' or 'rejected'.", "invalid_decision"));
      }

      const request = await AccessRequest.findById(req.params.id).select("+passwordHash");
      if (!request) {
        return res.status(404).json(formatError("Access request not found.", "request_not_found"));
      }

      request.status = decision;
      request.reviewedBy = req.user._id;
      request.reviewNote = note || null;

      // If approved, create or elevate user account
      if (decision === "approved" && request.email) {
        let user = await User.findOne({ email: request.email.toLowerCase().trim() });
        if (user) {
          user.role = request.role;
          user.status = "active";
          user.emailVerified = true;
          if (request.passwordHash) {
            user.passwordHash = request.passwordHash;
          }
          await user.save();
        } else {
          user = await User.create({
            name: request.name,
            email: request.email.toLowerCase().trim(),
            passwordHash: request.passwordHash,
            role: request.role,
            emailVerified: true,
            status: "active",
          });

          if (request.role === "provider") {
            await ProviderProfile.create({
              userId: user._id,
              organizationName: request.organization,
            }).catch(() => {});
          }
        }

        // Delete passwordHash from request
        request.passwordHash = undefined;
        await request.save();

        // Send approval email in background
        const portalUrl = `${getMailConfig().frontendUrl}/login?portal=${request.role}`;
        void sendAccessRequestApprovedEmail(request.email, {
          name: request.name,
          role: request.role,
          portalUrl,
        });
      } else if (decision === "rejected") {
        // Delete passwordHash on rejection
        request.passwordHash = undefined;
        await request.save();

        // Send rejection email in background
        void sendAccessRequestRejectedEmail(request.email, {
          name: request.name,
          role: request.role,
          note,
        });
      }

      await recordAudit({
        actorId: req.user._id,
        action: `access_request.${decision}`,
        targetType: "AccessRequest",
        targetId: request._id,
        details: { email: request.email, role: request.role, decision, note },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Access request for ${request.name} (${request.email}) has been ${decision}.`,
        request,
      });
    } catch (err) {
      console.error("Review access request error:", err);
      return res.status(500).json(formatError("Failed to review access request.", "request_review_failed"));
    }
  },
};

export default adminAccessRequestsController;
