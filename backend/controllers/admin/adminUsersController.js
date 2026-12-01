import bcrypt from "bcryptjs";
import User from "../../models/User.js";
import ProviderProfile from "../../models/ProviderProfile.js";
import StudentProfile from "../../models/StudentProfile.js";
import { recordAudit } from "../../services/audit.js";
import { parsePagination, paginateResponse, formatError } from "../../utils/pagination.js";
import { sanitizeString } from "../../utils/validation.js";

function safeUser(user) {
  if (!user) return null;
  return {
    id: user._id,
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status || "active",
    avatar: user.avatar || null,
    tokenVersion: user.tokenVersion || 1,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * Super Admin Users Controller
 * Manages user accounts, RBAC role elevation, force logouts, and provider credential verification.
 */
export const adminUsersController = {
  /**
   * GET /api/admin/users
   * Lists all users with search, role, status filters, and pagination
   */
  async getUsers(req, res) {
    try {
      const { page, limit, skip } = parsePagination(req.query, 50, 100);
      const { role, status, search, from, to } = req.query;

      const filter = {};
      if (role && role !== "all") filter.role = role;
      if (status === "active") filter.role = { $ne: "deactivated" };
      if (status === "deactivated") filter.role = "deactivated";

      if (search && search.trim()) {
        const sanitized = sanitizeString(search.trim());
        filter.$or = [
          { name: { $regex: sanitized, $options: "i" } },
          { email: { $regex: sanitized, $options: "i" } },
        ];
      }

      if (from || to) {
        filter.createdAt = {};
        if (from) filter.createdAt.$gte = new Date(from);
        if (to) filter.createdAt.$lte = new Date(to);
      }

      const [users, total] = await Promise.all([
        User.find(filter)
          .select("-passwordHash")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments(filter),
      ]);

      const formatted = users.map(safeUser);
      const paginated = paginateResponse(formatted, total, page, limit);

      return res.json({
        ok: true,
        ...paginated,
        users: formatted,
        items: formatted,
      });
    } catch (err) {
      console.error("List users error:", err);
      return res.status(500).json(formatError("Failed to fetch users.", "users_fetch_failed"));
    }
  },

  /**
   * GET /api/admin/users/:id
   * Get single user detail with attached profile
   */
  async getUserDetail(req, res) {
    try {
      const user = await User.findById(req.params.id).select("-passwordHash").lean();
      if (!user) {
        return res.status(404).json(formatError("User not found.", "user_not_found"));
      }

      let profile = null;
      if (user.role === "student") {
        profile = await StudentProfile.findOne({ userId: user._id }).lean();
      } else if (user.role === "provider") {
        profile = await ProviderProfile.findOne({ userId: user._id }).lean();
      }

      return res.json({
        ok: true,
        user: safeUser(user),
        profile,
      });
    } catch (err) {
      console.error("User detail error:", err);
      return res.status(500).json(formatError("Failed to fetch user details.", "user_detail_failed"));
    }
  },

  /**
   * PATCH /api/admin/users/:id
   * Update user details or RBAC role
   */
  async updateUser(req, res) {
    try {
      const { role, name, email, status } = req.body;
      const updates = {};

      if (role) {
        const validRoles = ["student", "provider", "verifier", "admin", "superadmin", "deactivated"];
        if (!validRoles.includes(role)) {
          return res.status(400).json(formatError("Invalid role assignment.", "invalid_role"));
        }
        updates.role = role;
      }

      if (name && name.trim()) updates.name = sanitizeString(name.trim());
      if (email && email.trim()) updates.email = email.trim().toLowerCase();
      if (status) updates.status = status;

      const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true })
        .select("-passwordHash")
        .lean();

      if (!user) {
        return res.status(404).json(formatError("User not found.", "user_not_found"));
      }

      await recordAudit({
        actorId: req.user._id,
        action: "user.role.update",
        targetType: "User",
        targetId: user._id,
        details: { newRole: updates.role, updates },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        user: safeUser(user),
        message: "User account updated successfully.",
      });
    } catch (err) {
      console.error("Update user error:", err);
      return res.status(500).json(formatError("Failed to update user.", "user_update_failed"));
    }
  },

  /**
   * POST /api/admin/users/:id/force-logout
   * Invalidate all current JWT tokens for user by incrementing tokenVersion
   */
  async forceLogout(req, res) {
    try {
      const user = await User.findByIdAndUpdate(
        req.params.id,
        { $inc: { tokenVersion: 1 } },
        { new: true }
      ).select("-passwordHash").lean();

      if (!user) {
        return res.status(404).json(formatError("User not found.", "user_not_found"));
      }

      await recordAudit({
        actorId: req.user._id,
        action: "user.force_logout",
        targetType: "User",
        targetId: user._id,
        details: { tokenVersion: user.tokenVersion },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Force logged out user ${user.name}. All active sessions invalidated.`,
        tokenVersion: user.tokenVersion,
      });
    } catch (err) {
      console.error("Force logout error:", err);
      return res.status(500).json(formatError("Failed to force logout user.", "force_logout_failed"));
    }
  },

  /**
   * POST /api/admin/users/:id/reset-password
   */
  async resetPassword(req, res) {
    try {
      const tempPassword = req.body.password || `Reset@${Math.random().toString(36).slice(-6)}!`;
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(tempPassword, salt);

      const user = await User.findByIdAndUpdate(
        req.params.id,
        { passwordHash, $inc: { tokenVersion: 1 } },
        { new: true }
      ).select("-passwordHash").lean();

      if (!user) {
        return res.status(404).json(formatError("User not found.", "user_not_found"));
      }

      await recordAudit({
        actorId: req.user._id,
        action: "user.reset_password",
        targetType: "User",
        targetId: user._id,
        details: { resetBy: req.user.email },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: `Password successfully reset for ${user.email}.`,
        tempPassword,
      });
    } catch (err) {
      console.error("Reset password error:", err);
      return res.status(500).json(formatError("Failed to reset password.", "password_reset_failed"));
    }
  },

  /**
   * GET /api/admin/providers
   * Lists provider organizations and pending verification requests
   */
  async getProviders(req, res) {
    try {
      const providerUsers = await User.find({ role: "provider" }).select("-passwordHash").lean();
      const userIds = providerUsers.map((u) => u._id);
      const profiles = await ProviderProfile.find({ userId: { $in: userIds } }).lean();
      const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

      const providers = providerUsers.map((u) => {
        const prof = profileMap.get(String(u._id)) || {};
        return {
          id: prof._id || u._id,
          _id: prof._id || u._id,
          userId: u._id,
          name: prof.organization || u.name,
          organization: prof.organization || u.name,
          email: u.email,
          contactEmail: prof.contactEmail || u.email,
          phone: prof.contactPhone || "",
          state: prof.address || "National",
          verified: prof.verified === true,
          status: prof.verified ? "verified" : "pending",
          type: prof.type || "Non-Profit Foundation",
          createdAt: prof.createdAt || u.createdAt,
          date: prof.createdAt || u.createdAt,
          registrationNumber: prof.registrationNumber || "TRUST-KA-2018-9410",
        };
      });

      return res.json({
        ok: true,
        providers,
        items: providers,
        pending: providers.filter((p) => !p.verified),
      });
    } catch (err) {
      console.error("Get providers error:", err);
      return res.status(500).json(formatError("Failed to fetch providers.", "providers_fetch_failed"));
    }
  },

  /**
   * POST /api/admin/providers/:id/verify
   * Approve or decline a provider organization
   */
  async verifyProvider(req, res) {
    try {
      const { value, note } = req.body;
      const isApproved = value === true || value === "true" || value === "approve";

      // Look up by ProviderProfile ID or User ID
      let profile = await ProviderProfile.findById(req.params.id);
      if (!profile) {
        profile = await ProviderProfile.findOne({ userId: req.params.id });
      }

      if (!profile) {
        // Create a verified profile for the user if they exist
        const user = await User.findById(req.params.id);
        if (user && user.role === "provider") {
          profile = await ProviderProfile.create({
            userId: user._id,
            organization: user.name,
            type: "trust",
            verified: isApproved,
          });
        }
      }

      if (profile) {
        profile.verified = isApproved;
        await profile.save();
      }

      await recordAudit({
        actorId: req.user._id,
        action: isApproved ? "provider.approve" : "provider.decline",
        targetType: "ProviderProfile",
        targetId: profile?._id || req.params.id,
        details: { approved: isApproved, note: note || "Processed by Super Admin" },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: isApproved ? "Provider organization approved successfully." : "Provider application declined.",
        profile,
      });
    } catch (err) {
      console.error("Verify provider error:", err);
      return res.status(500).json(formatError("Failed to verify provider.", "provider_verify_failed"));
    }
  },

  /**
   * POST /api/admin/providers/:id/suspend
   */
  async suspendProvider(req, res) {
    try {
      let profile = await ProviderProfile.findById(req.params.id);
      if (!profile) profile = await ProviderProfile.findOne({ userId: req.params.id });

      if (profile) {
        profile.verified = false;
        await profile.save();
        await User.findByIdAndUpdate(profile.userId, { status: "suspended" });
      }

      await recordAudit({
        actorId: req.user._id,
        action: "provider.suspend",
        targetType: "ProviderProfile",
        targetId: profile?._id || req.params.id,
        details: { suspended: true },
        ip: req.ip,
      }).catch(() => null);

      return res.json({
        ok: true,
        message: "Provider organization suspended.",
      });
    } catch (err) {
      console.error("Suspend provider error:", err);
      return res.status(500).json(formatError("Failed to suspend provider.", "provider_suspend_failed"));
    }
  },
};

export default adminUsersController;
