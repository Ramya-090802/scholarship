
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { formatError } from "../utils/pagination.js";

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  let token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token && (req.cookies?.token || req.cookies?.auth_token)) {
    token = req.cookies.token || req.cookies.auth_token;
  }

  if (!token && req.query?.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json(formatError("Authentication required.", "auth_required"));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;

    // Load user & verify tokenVersion for force-logout support
    const user = await User.findById(decoded.userId).select("-passwordHash");
    if (!user) {
      return res.status(401).json(formatError("Account not found or deactivated.", "account_not_found"));
    }

    if (
      decoded.tokenVersion !== undefined &&
      user.tokenVersion !== undefined &&
      decoded.tokenVersion !== user.tokenVersion
    ) {
      return res.status(401).json(
        formatError("Session has been invalidated. Please log in again.", "session_revoked")
      );
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json(formatError("Invalid or expired session.", "invalid_session"));
  }
}
