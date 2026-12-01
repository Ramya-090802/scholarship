/**
 * Shared Zod Validation Middleware and Sanitization Helper
 */

import { z } from "zod";
import { formatError } from "./pagination.js";

/**
 * Express middleware that validates req.body, req.query, or req.params against a Zod schema
 * @param {z.ZodSchema} schema - Zod schema to validate with
 * @param {"body"|"query"|"params"} [target="body"] - Request property to validate
 * @returns {import("express").RequestHandler}
 */
export function validate(schema, target = "body") {
  return (req, res, next) => {
    try {
      const parsed = schema.parse(req[target]);
      req[target] = parsed;
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        const issues = err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
          code: i.code,
        }));
        return res.status(400).json(
          formatError(
            `Validation failed for ${target}: ${issues.map((i) => `${i.path ? `${i.path}: ` : ""}${i.message}`).join("; ")}`,
            "validation_error",
            issues
          )
        );
      }
      return res.status(400).json(formatError("Invalid request input."));
    }
  };
}

/**
 * Strips HTML tags from input string to prevent stored XSS
 * @param {string} str
 * @returns {string}
 */
export function sanitizeString(str) {
  if (typeof str !== "string") return str;
  return str.replace(/<[^>]*>?/gm, "").trim();
}

export default {
  validate,
  sanitizeString,
};
