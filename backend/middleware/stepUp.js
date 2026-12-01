/**
 * Step-Up Authentication Middleware
 * Enforces recent password re-authentication (5-minute claim) for dangerous actions.
 */

import jwt from "jsonwebtoken";
import { formatError } from "../utils/pagination.js";

/**
 * Middleware requiring active step-up authentication claim
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
export function requireStepUp(req, res, next) {
  const token =
    req.cookies?.step_up_token ||
    req.headers?.["x-step-up-token"] ||
    req.headers?.["x-stepup-token"] ||
    null;

  if (!token) {
    return res.status(403).json(
      formatError(
        "Step-up authentication required for this sensitive action. Please confirm your password.",
        "step_up_required"
      )
    );
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.stepUp) {
      return res.status(403).json(
        formatError(
          "Invalid step-up claim. Please confirm your password.",
          "step_up_required"
        )
      );
    }

    const currentUserId = String(req.userId || req.user?._id || "");
    if (decoded.userId && currentUserId && decoded.userId !== currentUserId) {
      return res.status(403).json(
        formatError(
          "Step-up claim does not belong to the currently authenticated user.",
          "step_up_required"
        )
      );
    }

    req.stepUpVerified = true;
    next();
  } catch (err) {
    return res.status(403).json(
      formatError(
        "Step-up session expired or invalid. Please re-authenticate.",
        "step_up_required"
      )
    );
  }
}

export default requireStepUp;
