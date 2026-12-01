/**
 * requirePermission Middleware
 * Enforces role-based permissions declared in src/config/permissions.js.
 */

import { hasPermission } from "../config/permissions.js";
import User from "../models/User.js";
import { formatError } from "../utils/pagination.js";

/**
 * Middleware requiring at least one of the given permissions
 * @param  {...string} requiredPermissions
 * @returns {import("express").RequestHandler}
 */
export function requirePermission(...requiredPermissions) {
  return async (req, res, next) => {
    try {
      if (!req.user && req.userId) {
        req.user = await User.findById(req.userId).select("-passwordHash");
      }

      if (!req.user) {
        return res.status(401).json(formatError("Authentication required.", "auth_required"));
      }

      const userRole = req.user.role;
      const allowed = requiredPermissions.some((perm) => hasPermission(userRole, perm));

      if (!allowed) {
        return res.status(403).json({
          ...formatError(
            `Access denied. Role '${userRole}' lacks required permission(s): [${requiredPermissions.join(", ")}].`,
            "permission_denied"
          ),
          requiredPermissions,
          userRole,
        });
      }

      next();
    } catch (err) {
      console.error("Permission check error:", err);
      return res.status(500).json(formatError("Failed to authorize user permissions."));
    }
  };
}

export default requirePermission;
