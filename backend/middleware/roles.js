import User from "../models/User.js";

export function requireRole(...roles) {
  return async (req, res, next) => {
    try {
      // If req.user is not yet attached, fetch using req.userId (from requireAuth)
      if (!req.user && req.userId) {
        req.user = await User.findById(req.userId).select("-passwordHash");
      }

      if (!req.user) {
        return res.status(401).json({
          message: "Authentication required."
        });
      }

      const userRole = req.user.role;

      // Allow if direct match or if superadmin and admin is required
      const isAllowed =
        roles.includes(userRole) ||
        (roles.includes("admin") && userRole === "superadmin");

      if (!isAllowed) {
        return res.status(403).json({
          message: `Access denied. Requires one of roles: [${roles.join(", ")}]. Your role: ${userRole}`
        });
      }

      next();
    } catch (error) {
      console.error("Role authorization error:", error);
      res.status(500).json({
        message: "Failed to authorize user role."
      });
    }
  };
}

export default requireRole;
