import { Router } from "express";
import bcrypt from "bcryptjs";
import DASHBOARDS_CONFIG from "../config/dashboards.js";
import PORTALS_CONFIG from "../config/portals.js";
import AccessRequest from "../models/AccessRequest.js";
import User from "../models/User.js";
import {
  checkVerificationToken,
  sendAccessRequestReceivedEmail,
  sendNewAccessRequestSupportEmail,
} from "../src/utils/mail.js";

const router = Router();

// In-memory rate limiting counters for public endpoints
// 5 per hour per IP, 3 per 24 hours per email
const ipRequests = new Map();
const emailRequests = new Map();

function cleanOldEntries() {
  const now = Date.now();
  for (const [ip, data] of ipRequests.entries()) {
    if (now - data.resetTime > 60 * 60 * 1000) {
      ipRequests.delete(ip);
    }
  }
  for (const [email, data] of emailRequests.entries()) {
    if (now - data.resetTime > 24 * 60 * 60 * 1000) {
      emailRequests.delete(email);
    }
  }
}
const publicRateInterval = setInterval(cleanOldEntries, 15 * 60 * 1000);
if (publicRateInterval && typeof publicRateInterval.unref === "function") {
  publicRateInterval.unref();
}

// Basic HTML sanitization
function sanitize(str) {
  if (typeof str !== "string") return "";
  return str.replace(/[<>]/g, "").trim();
}

// ── GET /dashboards ──────────────────────────────────────────────────────────
// Returns metadata for the 4 role-based dashboards, cached for 5 minutes
router.get("/dashboards", (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    ok: true,
    dashboards: DASHBOARDS_CONFIG,
  });
});

// ── GET /portals ─────────────────────────────────────────────────────────────
// Returns 4 portals in order matching the design, cached for 5 minutes
router.get("/portals", (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    ok: true,
    portals: PORTALS_CONFIG,
  });
});

// ── POST /access-requests ────────────────────────────────────────────────────
// Submit an access request for provider or verifier dashboard
router.post("/access-requests", async (req, res) => {
  try {
    const {
      role,
      requestedRole,
      name,
      fullName,
      email,
      organization,
      organizationName,
      position,
      message,
      consent,
      website,
      verificationToken,
      password,
    } = req.body;

    // Honeypot check: If the hidden 'website' field is populated, silently return success
    if (website) {
      return res.status(200).json({
        ok: true,
        message: "Thanks. Our team will review your request and email you within 2 working days.",
      });
    }

    const cleanRole = String(requestedRole || role || "").trim().toLowerCase();
    const cleanName = sanitize(fullName || name);
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanOrg = sanitize(organizationName || organization);
    const cleanPos = sanitize(position);
    const cleanMsg = sanitize(message);
    const cleanPassword = String(password || "");

    // Validate role
    if (cleanRole === "admin" || cleanRole === "superadmin") {
      return res.status(400).json({
        ok: false,
        message: "Super admin access cannot be requested. Administrator accounts are created by invitation only.",
        error: "Super admin access cannot be requested.",
      });
    }

    if (!["provider", "verifier"].includes(cleanRole)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid dashboard role. Requests are only accepted for 'provider' or 'verifier'.",
        error: "Invalid role.",
      });
    }

    // Rate limiting: 5 per hour per IP
    const clientIp = req.ip || req.headers["x-forwarded-for"] || "unknown";
    const now = Date.now();
    const ipData = ipRequests.get(clientIp) || { count: 0, resetTime: now };
    if (now - ipData.resetTime > 60 * 60 * 1000) {
      ipData.count = 0;
      ipData.resetTime = now;
    }
    if (ipData.count >= 5) {
      return res.status(429).json({
        ok: false,
        message: "Too many requests from this network. Please try again after an hour.",
        error: "Rate limit exceeded.",
      });
    }
    ipData.count += 1;
    ipRequests.set(clientIp, ipData);

    // Rate limiting: 3 per 24 hours per email
    const emailData = emailRequests.get(cleanEmail) || { count: 0, resetTime: now };
    if (now - emailData.resetTime > 24 * 60 * 60 * 1000) {
      emailData.count = 0;
      emailData.resetTime = now;
    }
    if (emailData.count >= 3) {
      return res.status(429).json({
        ok: false,
        message: "Too many requests for this email address. Please allow 24 hours before submitting again.",
        error: "Rate limit exceeded.",
      });
    }
    emailData.count += 1;
    emailRequests.set(cleanEmail, emailData);

    // Validate verificationToken
    const tokenCheck = checkVerificationToken(verificationToken, {
      email: cleanEmail,
      purpose: "access_request_email",
      role: cleanRole,
    });
    if (!tokenCheck.valid) {
      const errorMap = {
        token_missing: {
          message: "Please verify your email address before submitting.",
          error: "Verification token required.",
        },
        token_expired: {
          message: "Verification token expired or invalid. Please verify your email again.",
          error: "Token expired.",
        },
        token_invalid: {
          message: "Verification token expired or invalid. Please verify your email again.",
          error: "Token expired.",
        },
      };
      const payload = errorMap[tokenCheck.reason] || {
        message: "Email verification does not match this request. Please verify again.",
        error: "Invalid verification token.",
      };
      return res.status(400).json({ ok: false, ...payload });
    }

    // Validate password (8-100 characters, at least one letter and one number, not equal to email)
    if (
      cleanPassword.length < 8 ||
      cleanPassword.length > 100 ||
      !/(?=.*[a-zA-Z])(?=.*[0-9])/.test(cleanPassword) ||
      cleanPassword.toLowerCase() === cleanEmail
    ) {
      return res.status(400).json({
        ok: false,
        message: "Password must be 8-100 characters, contain at least one letter and one number, and not match your email.",
        error: "Invalid password.",
      });
    }

    // Validate name
    if (!cleanName || cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({
        ok: false,
        message: "Full name must be between 2 and 80 characters.",
        error: "Invalid name.",
      });
    }

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        ok: false,
        message: "Please provide a valid official email address.",
        error: "Invalid email.",
      });
    }

    // Validate organization
    if (!cleanOrg || cleanOrg.length < 2 || cleanOrg.length > 120) {
      return res.status(400).json({
        ok: false,
        message: "Organization or institution name must be between 2 and 120 characters.",
        error: "Invalid organization.",
      });
    }

    // Validate message
    if (!cleanMsg || cleanMsg.length < 10 || cleanMsg.length > 1000) {
      return res.status(400).json({
        ok: false,
        message: "Message must be between 10 and 1000 characters.",
        error: "Invalid message.",
      });
    }

    // Validate consent
    if (!consent) {
      return res.status(400).json({
        ok: false,
        message: "You must consent to identity verification and communications.",
        error: "Consent required.",
      });
    }

    // Deduplication: check for pending request or existing account (no enumeration - return same success message)
    const existingPending = await AccessRequest.findOne({
      email: cleanEmail,
      role: cleanRole,
      status: "pending",
    });
    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingPending || existingUser) {
      return res.status(200).json({
        ok: true,
        message: "Thanks. Our team will review your request and email you within 2 working days.",
      });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, 12);

    // Create the AccessRequest document storing passwordHash
    const newRequest = await AccessRequest.create({
      role: cleanRole,
      name: cleanName,
      email: cleanEmail,
      organization: cleanOrg,
      position: cleanPos || null,
      message: cleanMsg,
      consent: Boolean(consent),
      status: "pending",
      passwordHash,
    });

    // Notify requester and support via centralized mail module
    await sendAccessRequestReceivedEmail(cleanEmail, {
      name: cleanName,
      role: cleanRole,
      organization: cleanOrg,
      position: cleanPos,
    });

    await sendNewAccessRequestSupportEmail(null, {
      name: cleanName,
      email: cleanEmail,
      role: cleanRole,
      organization: cleanOrg,
      position: cleanPos,
      message: cleanMsg,
      adminUrl: "/admin",
    });

    res.status(201).json({
      ok: true,
      message: "Thanks. Our team will review your request and email you within 2 working days.",
      requestId: newRequest._id,
    });
  } catch (err) {
    console.error("Access Request Error:", err);
    res.status(500).json({
      ok: false,
      message: "Internal server error processing access request. Please try again later.",
      error: err.message,
    });
  }
});

export default router;
