/**
 * Centralized Mail, Template, OTP & Verification Token Module
 * Single source of truth for Nodemailer transport, HTML/text templates,
 * outbound email dispatch, OTP lifecycle, and short-lived verification tokens.
 */

import dotenv from "dotenv";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";
import OtpCode from "../models/OtpCode.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure backend/.env is resolved regardless of current working directory
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(process.cwd(), "backend/.env") });

// ============================================================================
// 1. CONFIGURATION
// ============================================================================

const PRODUCT_NAME = "Scholarship Navigator AI";

const TRANSIENT_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ESOCKET",
  "EPIPE",
  "EAI_AGAIN",
  "ENOTFOUND",
  "EENVELOPE",
]);

function cleanOrigin(urlValue, fallback = "http://localhost:3000") {
  const raw = String(urlValue || fallback).trim().replace(/\/+$/, "");
  return raw || fallback;
}

export function getMailConfig() {
  const nodeEnv = process.env.NODE_ENV || "development";
  const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER || "";
  const rawSmtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS || "";
  const smtpPass = rawSmtpPass ? rawSmtpPass.replace(/\s+/g, "") : "";
  const smtpHost =
    process.env.SMTP_HOST ||
    (smtpUser && smtpUser.includes("gmail.com") ? "smtp.gmail.com" : "");
  const smtpPort = Number(
    process.env.SMTP_PORT || (smtpUser && smtpUser.includes("gmail.com") ? 465 : 587)
  );
  const mailFrom =
    process.env.MAIL_FROM ||
    (smtpUser
      ? `"${PRODUCT_NAME}" <${smtpUser}>`
      : `"${PRODUCT_NAME}" <no-reply@scholarshipnavigator.ai>`);
  const supportEmail =
    process.env.SUPPORT_EMAIL || "support@scholarshipnavigator.ai";
  const frontendUrl = cleanOrigin(
    process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || process.env.APP_URL,
    "http://localhost:3000"
  );

  const isSmtpConfigured = Boolean(
    smtpUser &&
      smtpPass &&
      (smtpHost || smtpUser.includes("gmail.com")) &&
      !smtpUser.includes("example.com") &&
      !smtpPass.includes("your_")
  );

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    mailFrom,
    supportEmail,
    frontendUrl,
    isSmtpConfigured,
    timeouts: {
      connectionTimeout: Number(process.env.MAIL_CONNECT_TIMEOUT_MS || 10000),
      greetingTimeout: Number(process.env.MAIL_GREETING_TIMEOUT_MS || 10000),
      socketTimeout: Number(process.env.MAIL_SOCKET_TIMEOUT_MS || 15000),
    },
    retries: {
      maxRetries: Number(process.env.MAIL_MAX_RETRIES ?? 2),
      retryDelayMs: Number(process.env.MAIL_RETRY_DELAY_MS ?? 300),
    },
    otp: {
      expiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES || 10),
      maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS || 5),
      cooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 60),
      hourlyEmailLimit: Number(process.env.OTP_HOURLY_EMAIL_LIMIT || 5),
      tokenExpiry: process.env.VERIFICATION_TOKEN_EXPIRY || "15m",
      jwtSecret: process.env.JWT_SECRET || "",
    },
  };
}

// ============================================================================
// 2. MAIL TRANSPORT
// ============================================================================

let cachedTransporter = null;
let cachedTransportKey = "";
let injectedTestTransport = null;

function buildTransportKey(cfg) {
  return `${cfg.smtpHost}|${cfg.smtpPort}|${cfg.smtpUser}|${cfg.isSmtpConfigured}`;
}

function getTransporter(config = getMailConfig()) {
  if (injectedTestTransport) return injectedTestTransport;
  if (!config.isSmtpConfigured) return null;

  const key = buildTransportKey(config);
  if (cachedTransporter && cachedTransportKey === key) {
    return cachedTransporter;
  }

  const baseOptions = {
    connectionTimeout: config.timeouts.connectionTimeout,
    greetingTimeout: config.timeouts.greetingTimeout,
    socketTimeout: config.timeouts.socketTimeout,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass,
    },
  };

  cachedTransporter = config.smtpUser.includes("gmail.com")
    ? nodemailer.createTransport({ service: "gmail", ...baseOptions })
    : nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpPort === 465,
        ...baseOptions,
      });

  cachedTransportKey = key;
  return cachedTransporter;
}

export function setTestTransport(transport) {
  injectedTestTransport = transport || null;
}

export function resetTestTransport() {
  injectedTestTransport = null;
}

export function createMemoryTransport() {
  const sent = [];
  return {
    sent,
    clear() {
      sent.length = 0;
    },
    async verify() {
      return true;
    },
    async sendMail(mailOptions) {
      const id = `test-${sent.length + 1}-${Date.now()}@memory.local`;
      sent.push({ ...mailOptions, messageId: id, sentAt: new Date() });
      return { messageId: id, accepted: [mailOptions.to] };
    },
  };
}

export async function verifyMailConnection() {
  const config = getMailConfig();
  if (injectedTestTransport) {
    if (typeof injectedTestTransport.verify === "function") {
      await injectedTestTransport.verify();
    }
    return { ok: true, mode: "test" };
  }

  if (!config.isSmtpConfigured) {
    if (config.isProduction) {
      return {
        ok: false,
        mode: "unconfigured",
        error: "SMTP service is not configured in production environment.",
      };
    }
    return { ok: true, mode: "dev-console" };
  }

  try {
    const transporter = getTransporter(config);
    await transporter.verify();
    return { ok: true, mode: "smtp" };
  } catch (err) {
    return { ok: false, mode: "smtp", error: err.message };
  }
}

// ============================================================================
// 3. EMAIL HELPERS
// ============================================================================

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveSafeUrl(rawUrl, frontendUrl = getMailConfig().frontendUrl) {
  if (!rawUrl) return "";
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) {
    return `${frontendUrl}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Block malformed or unsafe URL schemes
  }
  return "";
}

function renderButton(label, url, color = "#1f4fd8") {
  const safeUrl = resolveSafeUrl(url);
  if (!safeUrl) return { html: "", text: "" };
  const safeLabel = escapeHtml(label);
  const escapedUrl = escapeHtml(safeUrl);
  return {
    html: `
      <div style="margin:24px 0;text-align:center;">
        <a href="${escapedUrl}" style="display:inline-block;padding:12px 26px;background-color:${escapeHtml(color)};color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">${safeLabel}</a>
      </div>
      <p style="font-size:12px;color:#64748b;word-break:break-all;margin:0 0 18px;">Or open this link in your browser:<br><a href="${escapedUrl}" style="color:#1f4fd8;">${escapedUrl}</a></p>
    `,
    text: `\n${label}: ${safeUrl}`,
  };
}

function renderCodeBlock(code) {
  const safeCode = escapeHtml(code);
  return `
    <div style="background:#f0f4ff;border:2px dashed #1f4fd8;border-radius:12px;padding:18px;text-align:center;margin:24px 0;">
      <div style="font-family:monospace,Courier,sans-serif;font-size:34px;font-weight:800;letter-spacing:10px;color:#1f4fd8;margin:0;">${safeCode}</div>
    </div>
  `;
}

function renderDetailsBox(rows = []) {
  const validRows = rows.filter(
    (r) => r && r.label && r.value !== undefined && r.value !== null && r.value !== ""
  );
  if (!validRows.length) return { html: "", text: "" };

  const htmlRows = validRows
    .map(
      ({ label, value }) =>
        `<p style="margin:0 0 6px;font-size:14px;color:#334155;"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`
    )
    .join("");
  const textRows = validRows.map(({ label, value }) => `${label}: ${value}`).join("\n");

  return {
    html: `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px;margin:16px 0;">${htmlRows}</div>`,
    text: `\n${textRows}`,
  };
}

function renderEmailLayout({
  title,
  heading,
  bodyHtml,
  bodyText,
  actionButton = null,
  details = [],
  noteHtml = "",
  noteText = "",
  isEssential = false,
  unsubscribeUrl = null,
}) {
  const cfg = getMailConfig();
  const safeHeading = escapeHtml(heading || title);
  const safeTitle = escapeHtml(title || PRODUCT_NAME);
  const btn = actionButton
    ? renderButton(actionButton.label, actionButton.url, actionButton.color)
    : { html: "", text: "" };
  const detailsBox = renderDetailsBox(details);
  const prefsUrl = resolveSafeUrl(unsubscribeUrl || "/dashboard/notifications", cfg.frontendUrl);

  const footerNoteHtml = isEssential
    ? `This is an essential security or account email from ${PRODUCT_NAME} and cannot be turned off via notification preferences.`
    : `You are receiving this update from ${PRODUCT_NAME}. To unsubscribe or manage email preferences, visit <a href="${escapeHtml(prefsUrl)}" style="color:#64748b;">notification preferences</a>.`;

  const footerNoteText = isEssential
    ? `This is an essential security or account email from ${PRODUCT_NAME} and cannot be turned off.`
    : `Manage notification preferences or unsubscribe: ${prefsUrl}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${safeTitle}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#f5f7fa;margin:0;padding:24px;color:#12213b;">
  <div style="background-color:#ffffff;max-width:540px;margin:0 auto;border-radius:14px;border:1px solid #d4dde8;padding:32px 26px;">
    <div style="font-size:19px;font-weight:800;color:#1f4fd8;margin-bottom:20px;">${PRODUCT_NAME}</div>
    <h1 style="font-size:20px;color:#12213b;margin:0 0 14px;font-weight:700;">${safeHeading}</h1>
    <div style="font-size:14px;line-height:1.6;color:#4a5a74;">${bodyHtml}</div>
    ${detailsBox.html}
    ${btn.html}
    ${noteHtml ? `<div style="font-size:13px;color:#64748b;margin-top:12px;">${noteHtml}</div>` : ""}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;">
    <div style="font-size:12px;color:#94a3b8;line-height:1.5;">
      ${footerNoteHtml}<br>
      Support: <a href="mailto:${escapeHtml(cfg.supportEmail)}" style="color:#64748b;">${escapeHtml(cfg.supportEmail)}</a>
    </div>
  </div>
</body>
</html>`;

  const textParts = [
    PRODUCT_NAME,
    "",
    heading || title,
    "",
    bodyText,
    detailsBox.text,
    btn.text,
    noteText ? `\n${noteText}` : "",
    "",
    "---",
    footerNoteText,
    `Support: ${cfg.supportEmail}`,
  ].filter((part) => part !== undefined && part !== null && part !== "");

  return { html, text: textParts.join("\n") };
}

// ============================================================================
// 4. EMAIL TEMPLATES
// ============================================================================

const OTP_COPY_BY_PURPOSE = {
  register: {
    subjectPrefix: "verification code",
    heading: "Verify your email address",
    prompt: "Use the 6-digit code below to verify your email and finish creating your student account.",
  },
  registration: {
    subjectPrefix: "verification code",
    heading: "Verify your email address",
    prompt: "Use the 6-digit code below to verify your email and finish creating your student account.",
  },
  access_request: {
    subjectPrefix: "access request verification code",
    heading: "Verify your work email",
    prompt: "Use the 6-digit code below to verify your email for your institutional portal access request.",
  },
  email_verify: {
    subjectPrefix: "email verification code",
    heading: "Confirm your email address",
    prompt: "Use the 6-digit code below to verify your email address on your account.",
  },
  email_change: {
    subjectPrefix: "email change verification code",
    heading: "Confirm your new email address",
    prompt: "Use the 6-digit code below to confirm changing your account email address.",
  },
  password_reset: {
    subjectPrefix: "password reset code",
    heading: "Reset your password",
    prompt: "Use the 6-digit security code below to continue resetting your password.",
  },
};

export const emailTemplates = {
  otpCode({ code, purpose = "register", role = "", expiresMinutes = 10 } = {}) {
    const key = String(purpose || "register").toLowerCase();
    const copy = OTP_COPY_BY_PURPOSE[key] || OTP_COPY_BY_PURPOSE.register;
    const roleLabel =
      key === "access_request" && role
        ? ` (${role === "verifier" ? "Verifier" : "Provider"} Portal)`
        : "";
    const subject = `${code} is your ${PRODUCT_NAME} ${copy.subjectPrefix}`;
    const bodyHtml = `
      <p style="margin:0 0 12px;">${escapeHtml(copy.prompt)}${escapeHtml(roleLabel)}</p>
      ${renderCodeBlock(code)}
      <p style="margin:0;font-weight:600;">This code expires in ${Number(expiresMinutes)} minutes.</p>
    `;
    const bodyText = `${copy.prompt}${roleLabel}\n\nYour 6-digit verification code is: ${code}\n\nThis code expires in ${Number(expiresMinutes)} minutes. If you did not request this code, you can safely ignore this email.`;
    return {
      subject,
      ...renderEmailLayout({
        title: copy.heading,
        heading: copy.heading,
        bodyHtml,
        bodyText,
        isEssential: true,
      }),
    };
  },

  passwordResetLink({ name, resetLink, expiresHours = 1 } = {}) {
    const greeting = name ? `Hi ${escapeHtml(name)},` : "Hello,";
    const greetingText = name ? `Hi ${name},` : "Hello,";
    return {
      subject: `Reset Your Password - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Password Reset Request",
        heading: "Password Reset Request",
        bodyHtml: `<p style="margin:0 0 12px;">${greeting}</p><p style="margin:0;">We received a request to reset your password. Use the button below to choose a new password.</p>`,
        bodyText: `${greetingText}\n\nWe received a request to reset your password for your ${PRODUCT_NAME} account.`,
        actionButton: { label: "Reset Password", url: resetLink },
        noteHtml: `This link expires in ${Number(expiresHours)} hour. If you did not request a password reset, you can safely ignore this email.`,
        noteText: `This link expires in ${Number(expiresHours)} hour. If you did not request a password reset, you can safely ignore this email.`,
        isEssential: true,
      }),
    };
  },

  googleSignInNotice({ name, loginUrl = "/login" } = {}) {
    const greeting = name ? `Hi ${escapeHtml(name)},` : "Hello,";
    const greetingText = name ? `Hi ${name},` : "Hello,";
    return {
      subject: `Password Reset Request - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Google Sign-In Account",
        heading: "Sign in with Google",
        bodyHtml: `<p style="margin:0 0 12px;">${greeting}</p><p style="margin:0;">You requested a password reset, but your ${PRODUCT_NAME} account uses <strong>Google sign-in</strong>. Use the <strong>Continue with Google</strong> button on the login page.</p>`,
        bodyText: `${greetingText}\n\nYou requested a password reset, but your ${PRODUCT_NAME} account uses Google sign-in. Please sign in using 'Continue with Google'.`,
        actionButton: { label: "Go to Sign In", url: loginUrl },
        isEssential: true,
      }),
    };
  },

  passwordChanged({ name } = {}) {
    const cfg = getMailConfig();
    const greeting = name ? `Hi ${escapeHtml(name)},` : "Hello,";
    const greetingText = name ? `Hi ${name},` : "Hello,";
    return {
      subject: `Your Password Was Changed - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Password Changed",
        heading: "Your Password Was Changed",
        bodyHtml: `<p style="margin:0 0 12px;">${greeting}</p><p style="margin:0;">Your ${PRODUCT_NAME} password was successfully updated. If you did not perform this change, contact ${escapeHtml(cfg.supportEmail)} immediately.</p>`,
        bodyText: `${greetingText}\n\nYour ${PRODUCT_NAME} password was successfully changed. If you did not perform this change, contact ${cfg.supportEmail} immediately.`,
        isEssential: true,
      }),
    };
  },

  welcome({ name, role = "student", dashboardUrl = "/dashboard" } = {}) {
    const displayName = name || "there";
    return {
      subject: `Welcome to ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: `Welcome to ${PRODUCT_NAME}`,
        heading: `Welcome, ${displayName}!`,
        bodyHtml: `<p style="margin:0 0 12px;">Your ${escapeHtml(role)} account is ready. Complete your profile to unlock rule-based scholarship eligibility matching.</p>`,
        bodyText: `Welcome, ${displayName}!\n\nYour ${role} account on ${PRODUCT_NAME} is ready. Complete your profile to unlock rule-based scholarship eligibility matching.`,
        actionButton: { label: "Open Dashboard", url: dashboardUrl },
        isEssential: false,
      }),
    };
  },

  accessRequestReceived({ name, role, organization, position } = {}) {
    const roleLabel = role === "verifier" ? "Verifier" : "Scholarship Provider";
    return {
      subject: `Access Request Received: ${String(role || "").toUpperCase()} Dashboard`,
      ...renderEmailLayout({
        title: "Access Request Received",
        heading: "Access Request Received",
        bodyHtml: `<p style="margin:0 0 12px;">Hi <strong>${escapeHtml(name || "there")}</strong>,</p><p style="margin:0;">We received your request for access to the <strong>${escapeHtml(roleLabel)} Dashboard</strong>. Our team will review your credentials within 2 working days.</p>`,
        bodyText: `Hi ${name || "there"},\n\nWe received your request for access to the ${roleLabel} Dashboard. Our team will review your credentials within 2 working days.`,
        details: [
          { label: "Organization", value: organization },
          { label: "Role Requested", value: role },
          { label: "Position", value: position },
        ],
        isEssential: true,
      }),
    };
  },

  newAccessRequestSupport({
    name,
    email,
    role,
    organization,
    position,
    message,
    adminUrl = "/admin",
  } = {}) {
    return {
      subject: `New Access Request: ${name} (${organization}) - ${String(role || "").toUpperCase()}`,
      ...renderEmailLayout({
        title: "New Access Request",
        heading: "New Access Request Received",
        bodyHtml: `<p style="margin:0;">A new institutional access request has been submitted and requires review.</p>`,
        bodyText: `A new institutional access request has been submitted and requires review.`,
        details: [
          { label: "Name", value: name },
          { label: "Email", value: email },
          { label: "Organization", value: organization },
          { label: "Position", value: position },
          { label: "Role Requested", value: role },
          { label: "Message", value: message },
        ],
        actionButton: { label: "Review in Admin Dashboard", url: adminUrl },
        isEssential: true,
      }),
    };
  },

  accessRequestApproved({ name, role, portalUrl } = {}) {
    const portalName = role === "provider" ? "Scholarship Provider" : "Verifier";
    const fallbackUrl = `/login?portal=${encodeURIComponent(role || "provider")}`;
    return {
      subject: "Your Scholarship Navigator access request has been approved",
      ...renderEmailLayout({
        title: "Access Approved",
        heading: "Access Approved",
        bodyHtml: `<p style="margin:0 0 12px;">Hello <strong>${escapeHtml(name || "there")}</strong>,</p><p style="margin:0;">Your access request for the <strong>${escapeHtml(portalName)} Portal</strong> has been approved. You can now sign in using the password you set during your request.</p>`,
        bodyText: `Hello ${name || "there"},\n\nYour access request for the ${portalName} Portal has been approved. You can now sign in using the password you configured during your request.`,
        actionButton: {
          label: `Sign in to ${role === "provider" ? "Provider" : "Verifier"} Portal`,
          url: portalUrl || fallbackUrl,
          color: "#16a34a",
        },
        isEssential: true,
      }),
    };
  },

  accessRequestRejected({ name, role, note } = {}) {
    return {
      subject: "Scholarship Navigator access request update",
      ...renderEmailLayout({
        title: "Access Request Update",
        heading: "Access Request Update",
        bodyHtml: `<p style="margin:0 0 12px;">Hello <strong>${escapeHtml(name || "there")}</strong>,</p><p style="margin:0;">Thank you for your interest in ${PRODUCT_NAME}. Following review, your request for the <strong>${escapeHtml(role || "portal")}</strong> portal could not be approved at this time.</p>`,
        bodyText: `Hello ${name || "there"},\n\nThank you for your interest in ${PRODUCT_NAME}. Following review, your request for the ${role || "portal"} portal could not be approved at this time.`,
        details: note ? [{ label: "Reviewer Note", value: note }] : [],
        isEssential: true,
      }),
    };
  },

  invitation({ email, role, inviteUrl, inviterName, expiresDays = 7 } = {}) {
    const portalName = role === "verifier" ? "Verifier" : "Provider";
    return {
      subject: `You are invited to ${PRODUCT_NAME} (${portalName} Portal)`,
      ...renderEmailLayout({
        title: "Portal Invitation",
        heading: `Invitation to ${portalName} Portal`,
        bodyHtml: `<p style="margin:0 0 12px;">${inviterName ? `${escapeHtml(inviterName)} has invited` : "You have been invited"} (${escapeHtml(email || "")}) to join ${PRODUCT_NAME} as a <strong>${escapeHtml(portalName)}</strong>.</p>`,
        bodyText: `${inviterName ? `${inviterName} has invited` : "You have been invited"} (${email || ""}) to join ${PRODUCT_NAME} as a ${portalName}.`,
        actionButton: { label: "Accept Invitation", url: inviteUrl },
        noteHtml: `This invitation link expires in ${Number(expiresDays)} days.`,
        noteText: `This invitation link expires in ${Number(expiresDays)} days.`,
        isEssential: true,
      }),
    };
  },

  applicationStatusUpdate({
    name,
    scholarshipTitle,
    status,
    message,
    actionUrl = "/dashboard/applications",
  } = {}) {
    const statusText = String(status || "updated").replace(/_/g, " ");
    const summary =
      message || `Your application for "${scholarshipTitle || "your scholarship"}" is now ${statusText}.`;
    return {
      subject: `[${PRODUCT_NAME}] Application ${statusText}: ${scholarshipTitle || "Status Update"}`,
      ...renderEmailLayout({
        title: "Application Status Update",
        heading: "Application Status Update",
        bodyHtml: `<p style="margin:0 0 12px;">${name ? `Hi ${escapeHtml(name)},` : "Hello,"}</p><p style="margin:0;">${escapeHtml(summary)}</p>`,
        bodyText: `${name ? `Hi ${name},` : "Hello,"}\n\n${summary}`,
        details: [
          { label: "Scholarship", value: scholarshipTitle },
          { label: "Status", value: statusText },
        ],
        actionButton: { label: "View Application", url: actionUrl },
        isEssential: false,
      }),
    };
  },

  documentReviewed({
    name,
    documentType,
    decision,
    note,
    correctedValues = [],
    actionUrl = "/dashboard/documents",
  } = {}) {
    const docName = String(documentType || "Document").replace(/_/g, " ");
    const decisionMap = {
      verified: "Approved",
      approved: "Approved",
      rejected: "Rejected",
      reupload_requested: "Re-upload Requested",
    };
    const label = decisionMap[String(decision || "").toLowerCase()] || String(decision || "Reviewed");
    const details = [
      { label: "Document", value: docName },
      { label: "Outcome", value: label },
      ...(note ? [{ label: "Reviewer Note", value: note }] : []),
      ...(Array.isArray(correctedValues)
        ? correctedValues.map((c) => ({ label: `Corrected (${c.field})`, value: c.verifiedValue }))
        : []),
    ];
    return {
      subject: `[${PRODUCT_NAME}] Document ${label}: ${docName}`,
      ...renderEmailLayout({
        title: `Document ${label}`,
        heading: `Document Review: ${label}`,
        bodyHtml: `<p style="margin:0 0 12px;">${name ? `Hi ${escapeHtml(name)},` : "Hello,"}</p><p style="margin:0;">Your uploaded <strong>${escapeHtml(docName)}</strong> has been reviewed.</p>`,
        bodyText: `${name ? `Hi ${name},` : "Hello,"}\n\nYour uploaded ${docName} has been reviewed (${label}).`,
        details,
        actionButton: { label: "View Documents", url: actionUrl },
        isEssential: false,
      }),
    };
  },

  deadlineReminder({
    name,
    scholarshipTitle,
    daysLeft,
    isClosed = false,
    actionUrl = "/dashboard/scholarships",
  } = {}) {
    const subject = isClosed
      ? `[${PRODUCT_NAME}] Scholarship Closed: ${scholarshipTitle}`
      : `[${PRODUCT_NAME}] Deadline Reminder: ${daysLeft} ${Number(daysLeft) === 1 ? "day" : "days"} left`;
    const heading = isClosed
      ? "Scholarship Closed"
      : `Deadline Reminder (${daysLeft} ${Number(daysLeft) === 1 ? "day" : "days"} left)`;
    const bodyText = isClosed
      ? `The application deadline for "${scholarshipTitle}" has passed and the scholarship is now closed.`
      : `The deadline for "${scholarshipTitle}" is in ${daysLeft} ${Number(daysLeft) === 1 ? "day" : "days"}. Complete and submit your application soon.`;
    return {
      subject,
      ...renderEmailLayout({
        title: heading,
        heading,
        bodyHtml: `<p style="margin:0 0 12px;">${name ? `Hi ${escapeHtml(name)},` : "Hello,"}</p><p style="margin:0;">${escapeHtml(bodyText)}</p>`,
        bodyText: `${name ? `Hi ${name},` : "Hello,"}\n\n${bodyText}`,
        actionButton: { label: "View Scholarship", url: actionUrl },
        isEssential: false,
      }),
    };
  },

  newMatchingScholarship({
    name,
    scholarshipTitle,
    amount,
    deadline,
    actionUrl = "/dashboard/scholarships",
  } = {}) {
    return {
      subject: `[${PRODUCT_NAME}] New Scholarship Match: ${scholarshipTitle}`,
      ...renderEmailLayout({
        title: "New Scholarship Match",
        heading: "You Match a New Scholarship",
        bodyHtml: `<p style="margin:0 0 12px;">${name ? `Hi ${escapeHtml(name)},` : "Hello,"}</p><p style="margin:0;">Based on your profile, you are now eligible for <strong>${escapeHtml(scholarshipTitle || "a scholarship")}</strong>.</p>`,
        bodyText: `${name ? `Hi ${name},` : "Hello,"}\n\nBased on your profile, you are now eligible for ${scholarshipTitle || "a scholarship"}.`,
        details: [
          { label: "Scholarship", value: scholarshipTitle },
          { label: "Grant Amount", value: amount },
          { label: "Deadline", value: deadline },
        ],
        actionButton: { label: "Check Eligibility & Apply", url: actionUrl },
        isEssential: false,
      }),
    };
  },

  awardStatus({
    name,
    scholarshipTitle,
    status = "processing",
    amount,
    reference,
    reason,
    actionUrl = "/dashboard/applications",
  } = {}) {
    // Never include bank account numbers or IFSC details in outbound award emails
    const normalized = String(status || "processing").toLowerCase();
    const titles = {
      processing: "Award Disbursement Processing",
      paid: "Scholarship Grant Disbursed",
      failed: "Award Disbursement Issue",
    };
    const heading = titles[normalized] || "Award Disbursement Update";
    const summaryMap = {
      processing: `Your award disbursement for "${scholarshipTitle || "Scholarship"}" is currently being processed.`,
      paid: `Your scholarship grant for "${scholarshipTitle || "Scholarship"}" has been released to your registered payout method.`,
      failed: `We could not complete your grant disbursement for "${scholarshipTitle || "Scholarship"}". Please review your payout details in your portal.`,
    };
    const summary = summaryMap[normalized] || summaryMap.processing;
    return {
      subject: `[${PRODUCT_NAME}] ${heading}`,
      ...renderEmailLayout({
        title: heading,
        heading,
        bodyHtml: `<p style="margin:0 0 12px;">${name ? `Hi ${escapeHtml(name)},` : "Hello,"}</p><p style="margin:0;">${escapeHtml(summary)}</p>`,
        bodyText: `${name ? `Hi ${name},` : "Hello,"}\n\n${summary}`,
        details: [
          { label: "Scholarship", value: scholarshipTitle },
          { label: "Amount", value: amount },
          { label: "Reference", value: reference },
          ...(normalized === "failed" && reason ? [{ label: "Reason", value: reason }] : []),
        ],
        actionButton: { label: "View Award Status", url: actionUrl },
        isEssential: false,
      }),
    };
  },

  contactReceived({ name, subject: contactSubject } = {}) {
    return {
      subject: `We received your message - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Message Received",
        heading: "We Received Your Message",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(name || "there")},</p><p style="margin:0;">Thank you for contacting ${PRODUCT_NAME}. Our support team has received your inquiry${contactSubject ? ` ("${escapeHtml(contactSubject)}")` : ""} and will respond shortly.</p>`,
        bodyText: `Hi ${name || "there"},\n\nThank you for contacting ${PRODUCT_NAME}. Our support team has received your inquiry and will respond shortly.`,
        isEssential: true,
      }),
    };
  },

  contactSupportNotification({ name, email, subject: contactSubject, message } = {}) {
    return {
      subject: `[Support Contact] ${contactSubject || "New Inquiry"} from ${name || email || "User"}`,
      ...renderEmailLayout({
        title: "New Contact Form Submission",
        heading: "New Contact Inquiry",
        bodyHtml: `<p style="margin:0;">A new support message was submitted via the contact form.</p>`,
        bodyText: `A new support message was submitted via the contact form.`,
        details: [
          { label: "Name", value: name },
          { label: "Email", value: email },
          { label: "Subject", value: contactSubject },
          { label: "Message", value: message },
        ],
        isEssential: true,
      }),
    };
  },

  newsletterConfirmed({ email, unsubscribeUrl = "/dashboard/notifications" } = {}) {
    return {
      subject: `Subscribed to ${PRODUCT_NAME} Updates`,
      ...renderEmailLayout({
        title: "Newsletter Subscription Confirmed",
        heading: "Subscription Confirmed",
        bodyHtml: `<p style="margin:0;">You (${escapeHtml(email || "")}) are now subscribed to ${PRODUCT_NAME} scholarship alerts and deadline digests.</p>`,
        bodyText: `You (${email || ""}) are now subscribed to ${PRODUCT_NAME} scholarship alerts and deadline digests.`,
        isEssential: false,
        unsubscribeUrl,
      }),
    };
  },

  accountDeletionRequested({ name, cancelUrl = "/login", scheduledDate } = {}) {
    return {
      subject: `Account Deletion Requested - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Account Deletion Requested",
        heading: "Account Deletion Requested",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(name || "there")},</p><p style="margin:0;">We received a request to delete your ${PRODUCT_NAME} account${scheduledDate ? ` (scheduled for ${escapeHtml(scheduledDate)})` : ""}. If this was not you, cancel this request immediately.</p>`,
        bodyText: `Hi ${name || "there"},\n\nWe received a request to delete your ${PRODUCT_NAME} account. If this was not you, cancel this request immediately.`,
        actionButton: { label: "Cancel Account Deletion", url: cancelUrl, color: "#dc2626" },
        isEssential: true,
      }),
    };
  },

  dataExportReady({ name, downloadUrl = "/dashboard/profile", expiresHours = 24 } = {}) {
    return {
      subject: `Your Data Export is Ready - ${PRODUCT_NAME}`,
      ...renderEmailLayout({
        title: "Data Export Ready",
        heading: "Your Personal Data Export is Ready",
        bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(name || "there")},</p><p style="margin:0;">Your requested profile data export is ready to download. This link expires in ${Number(expiresHours)} hours.</p>`,
        bodyText: `Hi ${name || "there"},\n\nYour requested profile data export is ready to download. This link expires in ${Number(expiresHours)} hours.`,
        actionButton: { label: "Download Data Export", url: downloadUrl },
        isEssential: true,
      }),
    };
  },

  notificationGeneric({ title, message, link, isSecurity = false } = {}) {
    return {
      subject: `[${PRODUCT_NAME}] ${title}`,
      ...renderEmailLayout({
        title,
        heading: title,
        bodyHtml: `<p style="margin:0;">${escapeHtml(message)}</p>`,
        bodyText: message,
        actionButton: link ? { label: "View Details", url: link } : null,
        isEssential: Boolean(isSecurity),
      }),
    };
  },
};

// ============================================================================
// 5. SENDING
// ============================================================================

function isTransientMailError(err) {
  if (!err) return false;
  if (err.code && TRANSIENT_ERROR_CODES.has(String(err.code).toUpperCase())) {
    return true;
  }
  const codeNum = Number(err.responseCode);
  return codeNum >= 400 && codeNum < 500;
}

function sleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
  devConsoleLines = [],
} = {}) {
  const config = getMailConfig();

  if (!to || !subject) {
    return { ok: false, error: "Recipient and subject are required.", code: "invalid_mail_args" };
  }

  const transporter = getTransporter(config);

  if (!transporter) {
    if (!config.isProduction) {
      console.log("\n===========================================================");
      console.log(`✉️  [DEV EMAIL] Subject: ${subject}`);
      for (const line of devConsoleLines) {
        console.log(`   ${line}`);
      }
      console.log("💡  SMTP not configured in backend/.env; printed in dev mode only.");
      console.log("===========================================================\n");
      return { ok: true, mode: "dev-console", messageId: `dev-${Date.now()}` };
    }
    console.error("[mail] Cannot send email: SMTP service is not configured in production.");
    return {
      ok: false,
      error: "SMTP service is not configured in production environment.",
      code: "smtp_not_configured",
    };
  }

  const maxRetries = Math.max(0, config.retries.maxRetries);
  const retryDelayMs = Math.max(0, config.retries.retryDelayMs);
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const info = await transporter.sendMail({
        from: config.mailFrom,
        to,
        subject,
        text: text || subject,
        html,
      });
      return {
        ok: true,
        mode: injectedTestTransport ? "test" : "smtp",
        messageId: info?.messageId || null,
      };
    } catch (err) {
      lastError = err;
      const shouldRetry = attempt < maxRetries && isTransientMailError(err);
      if (shouldRetry) {
        await sleep(retryDelayMs * (attempt + 1));
        continue;
      }
      break;
    }
  }

  // Safe error logging (no recipient body, OTP codes, or tokens)
  console.error(
    `[mail] Dispatch failed (code=${lastError?.code || "unknown"}): ${lastError?.message || "Unknown SMTP error"}`
  );

  return {
    ok: false,
    error: lastError?.message || "Failed to send email.",
    code: lastError?.code || "mail_send_failed",
  };
}

export async function sendTemplatedEmail(templateName, toAddress, data = {}) {
  const renderer = emailTemplates[templateName];
  if (typeof renderer !== "function") {
    return {
      ok: false,
      error: `Unknown email template: ${templateName}`,
      code: "unknown_template",
    };
  }

  const { subject, html, text } = renderer(data);
  const devConsoleLines = [];
  if (templateName === "otpCode" && data.code) {
    devConsoleLines.push(`To: ${toAddress}`);
    devConsoleLines.push(`Purpose: ${data.purpose || "register"} | CODE: ${data.code}`);
  } else if (templateName === "passwordResetLink" && data.resetLink) {
    devConsoleLines.push(`To: ${toAddress}`);
    devConsoleLines.push(`Reset Link: ${data.resetLink}`);
  } else if (templateName === "invitation" && data.inviteUrl) {
    devConsoleLines.push(`To: ${toAddress}`);
    devConsoleLines.push(`Invite Link: ${data.inviteUrl}`);
  } else if (templateName === "accountDeletionRequested" && data.cancelUrl) {
    devConsoleLines.push(`To: ${toAddress}`);
    devConsoleLines.push(`Cancel Link: ${data.cancelUrl}`);
  } else {
    devConsoleLines.push(`To: ${toAddress}`);
  }

  return sendEmail({ to: toAddress, subject, html, text, devConsoleLines });
}

export const sendOtpEmail = (to, codeOrData, legacyPurpose = "register") => {
  const data =
    typeof codeOrData === "object" && codeOrData !== null
      ? codeOrData
      : { code: codeOrData, purpose: legacyPurpose };
  return sendTemplatedEmail("otpCode", to, data);
};
export const sendPasswordResetEmail = (to, data) => sendTemplatedEmail("passwordResetLink", to, data);
export const sendGoogleSignInNoticeEmail = (to, data) => sendTemplatedEmail("googleSignInNotice", to, data);
export const sendPasswordChangedEmail = (to, data) => sendTemplatedEmail("passwordChanged", to, data);
export const sendWelcomeEmail = (to, data) => sendTemplatedEmail("welcome", to, data);
export const sendAccessRequestReceivedEmail = (to, data) => sendTemplatedEmail("accessRequestReceived", to, data);
export const sendNewAccessRequestSupportEmail = (to, data) =>
  sendTemplatedEmail("newAccessRequestSupport", to || getMailConfig().supportEmail, data);
export const sendAccessRequestApprovedEmail = (to, data) => sendTemplatedEmail("accessRequestApproved", to, data);
export const sendAccessRequestRejectedEmail = (to, data) => sendTemplatedEmail("accessRequestRejected", to, data);
export const sendInvitationEmail = (to, data) => sendTemplatedEmail("invitation", to, data);
export const sendApplicationStatusEmail = (to, data) => sendTemplatedEmail("applicationStatusUpdate", to, data);
export const sendDocumentReviewedEmail = (to, data) => sendTemplatedEmail("documentReviewed", to, data);
export const sendDeadlineReminderEmail = (to, data) => sendTemplatedEmail("deadlineReminder", to, data);
export const sendNewMatchEmail = (to, data) => sendTemplatedEmail("newMatchingScholarship", to, data);
export const sendAwardStatusEmail = (to, data) => sendTemplatedEmail("awardStatus", to, data);
export const sendContactEmails = async ({ name, email, subject, message }) => {
  const supportRes = await sendTemplatedEmail("contactSupportNotification", getMailConfig().supportEmail, {
    name,
    email,
    subject,
    message,
  });
  const receiptRes = await sendTemplatedEmail("contactReceived", email, { name, subject });
  return { ok: supportRes.ok && receiptRes.ok, supportRes, receiptRes };
};
export const sendNewsletterConfirmationEmail = (to, data) => sendTemplatedEmail("newsletterConfirmed", to, data);
export const sendAccountDeletionRequestedEmail = (to, data) =>
  sendTemplatedEmail("accountDeletionRequested", to, data);
export const sendDataExportReadyEmail = (to, data) => sendTemplatedEmail("dataExportReady", to, data);
export const notifyByEmail = (to, data) => sendTemplatedEmail("notificationGeneric", to, data);
export const sendNotificationEmail = notifyByEmail;

// ============================================================================
// 6. OTP CORE
// ============================================================================

function normalizeOtpPurpose(rawPurpose) {
  const cleaned = String(rawPurpose || OTP_PURPOSES.REGISTRATION).trim().toLowerCase();
  if (cleaned === "registration") return OTP_PURPOSES.REGISTRATION;
  return cleaned;
}

function getOtpSettings(purpose) {
  const normalized = normalizeOtpPurpose(purpose);
  const base = OTP_PURPOSE_SETTINGS[normalized];
  if (!base) return null;
  const cfgOtp = getMailConfig().otp;
  return {
    ...base,
    expiryMinutes: cfgOtp.expiryMinutes || base.expiryMinutes,
    maxAttempts: cfgOtp.maxAttempts || base.maxAttempts,
    cooldownSeconds: cfgOtp.cooldownSeconds || base.cooldownSeconds,
    hourlyEmailLimit: cfgOtp.hourlyEmailLimit || base.hourlyEmailLimit,
  };
}

function getJwtSecret() {
  const cfg = getMailConfig();
  if (cfg.otp.jwtSecret) return cfg.otp.jwtSecret;
  if (cfg.isProduction) {
    throw new Error("JWT_SECRET must be configured in production.");
  }
  return "default_otp_secret";
}

export function generateOtpCode() {
  return crypto.randomInt(0, 1000000).toString().padStart(6, "0");
}

export function hashOtpCode(code) {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(String(code || "").trim())
    .digest("hex");
}

function constantTimeHashEquals(hashA, hashB) {
  const bufA = Buffer.from(String(hashA || ""), "utf8");
  const bufB = Buffer.from(String(hashB || ""), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function invalidateOtps(email, purpose) {
  const emailNorm = String(email || "").trim().toLowerCase();
  const normalizedPurpose = normalizeOtpPurpose(purpose);
  if (!emailNorm) return { invalidatedCount: 0 };

  const res = await OtpCode.updateMany(
    { email: emailNorm, purpose: normalizedPurpose, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );
  return { invalidatedCount: res.modifiedCount || 0 };
}

export async function sendOtp({
  email,
  purpose = OTP_PURPOSES.REGISTRATION,
  role = null,
  ip = null,
} = {}) {
  const emailNorm = String(email || "").trim().toLowerCase();
  const normalizedPurpose = normalizeOtpPurpose(purpose);
  const cleanRole = role ? String(role).trim().toLowerCase() : null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    return {
      ok: false,
      status: 400,
      reason: "invalid_email",
      message: "Please enter a valid email address.",
      error: "Please enter a valid email address.",
    };
  }

  const settings = getOtpSettings(normalizedPurpose);
  if (!settings) {
    return {
      ok: false,
      status: 400,
      reason: "invalid_purpose",
      message: "Invalid OTP purpose.",
      error: "Invalid OTP purpose.",
    };
  }

  if (settings.requireRole && !settings.allowedRoles.includes(cleanRole)) {
    return {
      ok: false,
      status: 400,
      reason: "invalid_role",
      message: "Access requests are only accepted for provider or verifier.",
      error: "Invalid role.",
    };
  }

  if (settings.blockIfAccountExists) {
    const existingUser = await User.findOne({ email: emailNorm }).select("_id").lean();
    if (existingUser) {
      return {
        ok: false,
        status: 409,
        reason: "account_exists",
        message: settings.existingAccountMessage,
        error: settings.existingAccountMessage,
      };
    }
  }

  // Enforce resend cooldown per email + purpose (60s)
  const cooldownMs = settings.cooldownSeconds * 1000;
  const lastActiveOtp = await OtpCode.findOne({
    email: emailNorm,
    purpose: normalizedPurpose,
    consumedAt: null,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (lastActiveOtp) {
    const elapsedMs = Date.now() - new Date(lastActiveOtp.createdAt).getTime();
    if (elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      return {
        ok: false,
        status: 429,
        reason: "cooldown",
        retryAfterSeconds,
        message: `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
        error: `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
      };
    }
  }

  // Enforce per-email hourly limit (5 sends per hour)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const hourlyCount = await OtpCode.countDocuments({
    email: emailNorm,
    purpose: normalizedPurpose,
    createdAt: { $gte: oneHourAgo },
  });

  if (hourlyCount >= settings.hourlyEmailLimit) {
    return {
      ok: false,
      status: 429,
      reason: "rate_limited",
      message: "Too many OTP requests for this email address. Please try again after an hour.",
      error: "Too many OTP requests for this email address. Please try again after an hour.",
    };
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code);
  const expiresAt = new Date(Date.now() + settings.expiryMinutes * 60 * 1000);

  await invalidateOtps(emailNorm, normalizedPurpose);

  const createdRecord = await OtpCode.create({
    email: emailNorm,
    codeHash,
    purpose: normalizedPurpose,
    attempts: 0,
    expiresAt,
  });

  const mailResult = await sendOtpEmail(emailNorm, {
    code,
    purpose: normalizedPurpose,
    role: cleanRole || "",
    expiresMinutes: settings.expiryMinutes,
  });

  if (!mailResult.ok) {
    await OtpCode.deleteOne({ _id: createdRecord._id }).catch(() => {});
    return {
      ok: false,
      status: 500,
      reason: "mail_send_failed",
      message: "Unable to send verification code. Please try again.",
      error: "Unable to send verification code. Please try again.",
    };
  }

  return {
    ok: true,
    status: 200,
    email: emailNorm,
    purpose: normalizedPurpose,
    ip: ip || undefined,
    message: `We sent a 6-digit code to ${emailNorm}. It expires in ${settings.expiryMinutes} minutes.`,
    expiresInSeconds: settings.expiryMinutes * 60,
    resendAfterSeconds: settings.cooldownSeconds,
  };
}

export async function verifyOtp({
  email,
  code,
  purpose = OTP_PURPOSES.REGISTRATION,
  role = null,
} = {}) {
  const emailNorm = String(email || "").trim().toLowerCase();
  const cleanCode = String(code || "").trim();
  const normalizedPurpose = normalizeOtpPurpose(purpose);
  const cleanRole = role ? String(role).trim().toLowerCase() : null;

  if (!emailNorm || !/^\d{6}$/.test(cleanCode)) {
    return {
      verified: false,
      status: 400,
      reason: "invalid_format",
      message: "Please enter a valid 6-digit verification code.",
      error: "Please enter a valid 6-digit verification code.",
    };
  }

  const settings = getOtpSettings(normalizedPurpose);
  if (!settings) {
    return {
      verified: false,
      status: 400,
      reason: "invalid_purpose",
      message: "Invalid OTP purpose.",
      error: "Invalid OTP purpose.",
    };
  }

  const record = await OtpCode.findOne({
    email: emailNorm,
    purpose: normalizedPurpose,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (!record || new Date(record.expiresAt) <= new Date()) {
    return {
      verified: false,
      status: 400,
      reason: "expired_or_missing",
      message: "Verification code has expired or does not exist. Please request a new code.",
      error: "Verification code has expired or does not exist. Please request a new code.",
    };
  }

  if (record.attempts >= settings.maxAttempts) {
    record.consumedAt = new Date();
    await record.save();
    return {
      verified: false,
      status: 400,
      reason: "max_attempts_exceeded",
      attemptsLeft: 0,
      attemptsRemaining: 0,
      message: "Too many failed attempts. This code has expired. Please request a new code.",
      error: "Too many failed attempts. This code has expired. Please request a new code.",
    };
  }

  const computedHash = hashOtpCode(cleanCode);
  const isMatch = constantTimeHashEquals(computedHash, record.codeHash);

  if (!isMatch) {
    record.attempts += 1;
    const remaining = Math.max(0, settings.maxAttempts - record.attempts);
    if (remaining <= 0) {
      record.consumedAt = new Date();
      await record.save();
      return {
        verified: false,
        status: 400,
        reason: "max_attempts_exceeded",
        attemptsLeft: 0,
        attemptsRemaining: 0,
        message: "Too many failed attempts. Code invalidated. Please request a new code.",
        error: "Too many failed attempts. Code invalidated. Please request a new code.",
      };
    }
    await record.save();
    return {
      verified: false,
      status: 400,
      reason: "incorrect_code",
      attemptsLeft: remaining,
      attemptsRemaining: remaining,
      message: `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      error: `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
    };
  }

  record.consumedAt = new Date();
  await record.save();

  let verificationToken;
  if (settings.issuesVerificationToken) {
    verificationToken = signVerificationToken({
      email: emailNorm,
      purpose: settings.tokenPurpose,
      role: normalizedPurpose === OTP_PURPOSES.ACCESS_REQUEST ? cleanRole : null,
    });
  }

  return {
    verified: true,
    status: 200,
    email: emailNorm,
    purpose: normalizedPurpose,
    message: "Email verified successfully!",
    ...(verificationToken ? { verificationToken } : {}),
  };
}

export async function cleanupExpiredOtps(nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const res = await OtpCode.deleteMany({
    $or: [
      { expiresAt: { $lt: now } },
      { consumedAt: { $ne: null, $lt: twoHoursAgo } },
    ],
  });
  return { deletedOtps: res.deletedCount || 0 };
}

export async function cleanupExpiredMailRecords(nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const [otpRes, tokenRes] = await Promise.all([
    cleanupExpiredOtps(now),
    PasswordResetToken.deleteMany({
      $or: [{ expiresAt: { $lt: now } }, { consumedAt: { $ne: null } }],
    }),
  ]);
  return {
    deletedOtps: otpRes.deletedOtps,
    deletedTokens: tokenRes.deletedCount || 0,
  };
}

// ============================================================================
// 7. OTP PURPOSES
// ============================================================================

export const OTP_PURPOSES = Object.freeze({
  REGISTRATION: "register",
  ACCESS_REQUEST: "access_request",
  EMAIL_VERIFY: "email_verify",
  EMAIL_CHANGE: "email_change",
  PASSWORD_RESET: "password_reset",
});

export const OTP_PURPOSE_SETTINGS = Object.freeze({
  [OTP_PURPOSES.REGISTRATION]: Object.freeze({
    purpose: OTP_PURPOSES.REGISTRATION,
    expiryMinutes: 10,
    maxAttempts: 5,
    cooldownSeconds: 60,
    hourlyEmailLimit: 5,
    blockIfAccountExists: true,
    existingAccountMessage: "An account with this email already exists. Try signing in.",
    issuesVerificationToken: true,
    tokenPurpose: "email_verified",
    wording: "student account registration",
  }),
  [OTP_PURPOSES.ACCESS_REQUEST]: Object.freeze({
    purpose: OTP_PURPOSES.ACCESS_REQUEST,
    expiryMinutes: 10,
    maxAttempts: 5,
    cooldownSeconds: 60,
    hourlyEmailLimit: 5,
    blockIfAccountExists: false,
    requireRole: true,
    allowedRoles: ["provider", "verifier"],
    issuesVerificationToken: true,
    tokenPurpose: "access_request_email",
    wording: "institutional portal access request",
  }),
  [OTP_PURPOSES.EMAIL_VERIFY]: Object.freeze({
    purpose: OTP_PURPOSES.EMAIL_VERIFY,
    expiryMinutes: 10,
    maxAttempts: 5,
    cooldownSeconds: 60,
    hourlyEmailLimit: 5,
    blockIfAccountExists: false,
    issuesVerificationToken: false,
    tokenPurpose: "email_verified",
    wording: "email verification",
  }),
  [OTP_PURPOSES.EMAIL_CHANGE]: Object.freeze({
    purpose: OTP_PURPOSES.EMAIL_CHANGE,
    expiryMinutes: 10,
    maxAttempts: 5,
    cooldownSeconds: 60,
    hourlyEmailLimit: 5,
    blockIfAccountExists: true,
    existingAccountMessage: "This email address is already registered to another account.",
    issuesVerificationToken: false,
    tokenPurpose: "email_change_verified",
    wording: "email address change",
  }),
  [OTP_PURPOSES.PASSWORD_RESET]: Object.freeze({
    purpose: OTP_PURPOSES.PASSWORD_RESET,
    expiryMinutes: 10,
    maxAttempts: 5,
    cooldownSeconds: 60,
    hourlyEmailLimit: 5,
    blockIfAccountExists: false,
    issuesVerificationToken: true,
    tokenPurpose: "password_reset_verified",
    wording: "password reset",
  }),
});

export const sendRegistrationOtp = ({ email, ip }) =>
  sendOtp({ email, purpose: OTP_PURPOSES.REGISTRATION, ip });
export const verifyRegistrationOtp = ({ email, code }) =>
  verifyOtp({ email, code, purpose: OTP_PURPOSES.REGISTRATION });

export const sendAccessRequestOtp = ({ email, role, ip }) =>
  sendOtp({ email, purpose: OTP_PURPOSES.ACCESS_REQUEST, role, ip });
export const verifyAccessRequestOtp = ({ email, code, role }) =>
  verifyOtp({ email, code, purpose: OTP_PURPOSES.ACCESS_REQUEST, role });

export const sendEmailVerifyOtp = ({ email, ip }) =>
  sendOtp({ email, purpose: OTP_PURPOSES.EMAIL_VERIFY, ip });
export const verifyEmailVerifyOtp = ({ email, code }) =>
  verifyOtp({ email, code, purpose: OTP_PURPOSES.EMAIL_VERIFY });

export const sendEmailChangeOtp = ({ email, ip }) =>
  sendOtp({ email, purpose: OTP_PURPOSES.EMAIL_CHANGE, ip });
export const verifyEmailChangeOtp = ({ email, code }) =>
  verifyOtp({ email, code, purpose: OTP_PURPOSES.EMAIL_CHANGE });

export const sendPasswordResetOtp = ({ email, ip }) =>
  sendOtp({ email, purpose: OTP_PURPOSES.PASSWORD_RESET, ip });
export const verifyPasswordResetOtp = ({ email, code }) =>
  verifyOtp({ email, code, purpose: OTP_PURPOSES.PASSWORD_RESET });

// ============================================================================
// 8. VERIFICATION TOKENS
// ============================================================================

export function signVerificationToken({ email, purpose = "email_verified", role = null } = {}) {
  const emailNorm = String(email || "").trim().toLowerCase();
  const tokenPurpose = String(purpose || "email_verified").trim();
  const payload = { email: emailNorm, purpose: tokenPurpose };
  if (role) {
    payload.role = String(role).trim().toLowerCase();
  }
  const expiresIn = getMailConfig().otp.tokenExpiry || "15m";
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export function checkVerificationToken(token, expected = {}) {
  if (!token || typeof token !== "string") {
    return {
      valid: false,
      reason: "token_missing",
      message: "Please verify your email address first.",
    };
  }

  let decoded;
  try {
    decoded = jwt.verify(token.trim(), getJwtSecret());
  } catch (err) {
    const expired = err?.name === "TokenExpiredError";
    return {
      valid: false,
      reason: expired ? "token_expired" : "token_invalid",
      message: "Email verification token has expired. Please verify your email again.",
    };
  }

  const expectedEmail = expected.email ? String(expected.email).trim().toLowerCase() : null;
  const expectedPurpose = expected.purpose ? String(expected.purpose).trim() : null;
  const expectedRole = expected.role ? String(expected.role).trim().toLowerCase() : null;

  if (expectedPurpose && decoded.purpose !== expectedPurpose) {
    return {
      valid: false,
      reason: "purpose_mismatch",
      message: "Email verification does not match this request. Please verify again.",
    };
  }

  if (expectedEmail && decoded.email !== expectedEmail) {
    return {
      valid: false,
      reason: "email_mismatch",
      message: "Email verification does not match this email. Please verify again.",
    };
  }

  if (expectedRole && decoded.role !== expectedRole) {
    return {
      valid: false,
      reason: "role_mismatch",
      message: "Email verification does not match this role. Please verify again.",
    };
  }

  return { valid: true, decoded };
}

// ============================================================================
// 9. EXPORTS
// ============================================================================

export default {
  getMailConfig,                  // Read SMTP, URL, and OTP environment configuration
  verifyMailConnection,           // Verify SMTP or dev/test mail transport readiness
  setTestTransport,               // Install an injectable transport for tests
  resetTestTransport,             // Clear injectable test transport
  createMemoryTransport,          // Build an in-memory email capture transport
  escapeHtml,                     // Escape user-provided text before HTML interpolation
  emailTemplates,                 // Registry of HTML/text email template builders
  sendEmail,                      // Non-throwing Nodemailer sender with retries & dev fallback
  sendTemplatedEmail,             // Render and dispatch any named email template
  sendOtpEmail,                   // Send purpose-specific 6-digit OTP email
  sendPasswordResetEmail,         // Send 1-hour password reset link email
  sendGoogleSignInNoticeEmail,    // Notify Google-only accounts requesting password reset
  sendPasswordChangedEmail,       // Confirm password change security notice
  sendWelcomeEmail,               // Send post-registration welcome email
  sendAccessRequestReceivedEmail, // Confirm institutional access request receipt
  sendNewAccessRequestSupportEmail, // Alert SUPPORT_EMAIL of new access request
  sendAccessRequestApprovedEmail, // Notify requester of portal access approval
  sendAccessRequestRejectedEmail, // Notify requester of access request rejection
  sendInvitationEmail,            // Send provider/verifier invitation link email
  sendApplicationStatusEmail,     // Notify student of application status update
  sendDocumentReviewedEmail,      // Notify student of document verification outcome
  sendDeadlineReminderEmail,      // Send deadline reminder or scholarship closed notice
  sendNewMatchEmail,              // Notify student of newly matched scholarship
  sendAwardStatusEmail,           // Notify student of award processing/paid/failed status
  sendContactEmails,              // Send contact receipt & support inquiry alert
  sendNewsletterConfirmationEmail,// Confirm newsletter subscription
  sendAccountDeletionRequestedEmail, // Send account deletion confirmation with cancel link
  sendDataExportReadyEmail,       // Notify student that data export is ready
  notifyByEmail,                  // Send preference-gated/security notification email
  sendNotificationEmail,          // Alias for notifyByEmail
  OTP_PURPOSES,                   // Supported OTP purpose constants
  OTP_PURPOSE_SETTINGS,           // Per-purpose OTP rules and limits
  generateOtpCode,                // Generate 6-digit zero-padded OTP via crypto.randomInt
  hashOtpCode,                    // Hash OTP code with HMAC-SHA256
  sendOtp,                        // Create, store hashed, and email an OTP code
  verifyOtp,                      // Verify OTP with timingSafeEqual and 5-attempt limit
  invalidateOtps,                 // Mark active unconsumed OTPs invalid
  sendRegistrationOtp,            // Send OTP for student registration
  verifyRegistrationOtp,          // Verify student registration OTP and sign token
  sendAccessRequestOtp,           // Send OTP for institutional access request
  verifyAccessRequestOtp,         // Verify access request OTP and sign role token
  sendEmailVerifyOtp,             // Send OTP for account email verification
  verifyEmailVerifyOtp,           // Verify account email verification OTP
  sendEmailChangeOtp,             // Send OTP for student email change
  verifyEmailChangeOtp,           // Verify student email change OTP
  sendPasswordResetOtp,           // Send OTP for password reset flow
  verifyPasswordResetOtp,         // Verify password reset OTP and sign token
  signVerificationToken,          // Sign 15-minute email/purpose/role JWT token
  checkVerificationToken,         // Verify signed verificationToken safely
  cleanupExpiredOtps,             // Delete expired and old consumed OTP records
  cleanupExpiredMailRecords,      // Purge expired/consumed OTPs and reset tokens
};
