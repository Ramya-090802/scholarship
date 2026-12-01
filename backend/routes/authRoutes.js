import { Router } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { rateLimit } from "express-rate-limit";

import User from "../models/User.js";
import AccessRequest from "../models/AccessRequest.js";
import Invitation from "../models/Invitation.js";
import AuditLog from "../models/AuditLog.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import ProviderProfile from "../models/ProviderProfile.js";
import {
  sendOtp,
  verifyOtp,
  sendEmailVerifyOtp,
  verifyEmailVerifyOtp,
  checkVerificationToken,
  sendPasswordResetEmail,
  sendGoogleSignInNoticeEmail,
  sendPasswordChangedEmail,
  getMailConfig,
} from "../src/utils/mail.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// ─── Rate limiting ────────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 minutes
  max: 20,                      // 20 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again in 15 minutes.", error: "Too many requests. Please try again in 15 minutes." }
});

const otpSendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour
  max: 10,                     // max 10 requests per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many OTP requests. Please try again after an hour.", error: "Too many OTP requests. Please try again after an hour." }
});

const forgotLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour
  max: 5,                      // 5 per hour per IP / email
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests. Please try again after an hour.", error: "Too many requests." }
});

const emailVerifyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour
  max: 10,                     // 10 per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification requests. Please try again later.", error: "Too many requests." }
});

const googleLimiter = rateLimit({
  windowMs: 60 * 1000,         // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Please wait a moment." }
});

// ─── Google OAuth constants ───────────────────────────────────────────────────
const GOOGLE_AUTH_URL   = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL  = "https://oauth2.googleapis.com/token";
const GOOGLE_INFO_URL   = "https://www.googleapis.com/oauth2/v3/userinfo";

function backendCallbackUrl() {
  return `${process.env.BACKEND_URL || "http://localhost:5000"}/api/auth/callback/google`;
}

import { recordAudit } from "../services/audit.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────
export function createToken(userId, role = "student", tokenVersion = 1) {
  if (typeof userId === "object" && userId !== null) {
    const u = userId;
    userId = u._id || u.id || u.userId;
    role = u.role || role;
    tokenVersion = u.tokenVersion || tokenVersion;
  }

  const isStaff = ["admin", "superadmin", "provider", "verifier"].includes(role);
  const expiresIn = isStaff
    ? (process.env.STAFF_SESSION_EXPIRY || "8h")
    : (process.env.STUDENT_SESSION_EXPIRY || "7d");

  return jwt.sign(
    { userId: String(userId), role, tokenVersion: tokenVersion || 1 },
    process.env.JWT_SECRET,
    { expiresIn }
  );
}

function safeUser(user) {
  return {
    id:            user._id,
    name:          user.name,
    email:         user.email,
    role:          user.role,
    avatar:        user.avatar || null,
    emailVerified: user.emailVerified,
    provider:      user.provider,
    lastLoginAt:   user.lastLoginAt || null
  };
}

// ─── OTP: SEND ───────────────────────────────────────────────────────────────
router.post("/otp/send", otpSendLimiter, async (req, res) => {
  try {
    const result = await sendOtp({
      email: req.body.email,
      purpose: req.body.purpose || "register",
      role: req.body.role || null,
      ip: req.ip,
    });

    if (!result.ok) {
      return res.status(result.status).json({
        message: result.message,
        error: result.error,
        ...(result.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      });
    }

    // Never return the code in response
    return res.json({
      ok: true,
      message: result.message,
      expiresInSeconds: result.expiresInSeconds,
      resendAfterSeconds: result.resendAfterSeconds,
    });
  } catch (err) {
    console.error("OTP Send error:", err.message);
    return res.status(500).json({
      message: "Unable to send verification code. Please try again.",
      error: "Unable to send verification code. Please try again.",
    });
  }
});

// ─── OTP: VERIFY ─────────────────────────────────────────────────────────────
router.post("/otp/verify", async (req, res) => {
  try {
    const result = await verifyOtp({
      email: req.body.email,
      code: req.body.code,
      purpose: req.body.purpose || "register",
      role: req.body.role || null,
    });

    if (!result.verified) {
      return res.status(result.status).json({
        message: result.message,
        error: result.error,
        ...(result.attemptsRemaining !== undefined
          ? { attemptsRemaining: result.attemptsRemaining }
          : {}),
      });
    }

    return res.json({
      ok: true,
      message: result.message,
      verificationToken: result.verificationToken,
    });
  } catch (err) {
    console.error("OTP Verify error:", err.message);
    return res.status(500).json({
      message: "Unable to verify code. Please try again.",
      error: "Unable to verify code. Please try again.",
    });
  }
});

// ─── Email + password: REGISTER ───────────────────────────────────────────────
router.post("/register", authLimiter, async (req, res) => {
  try {
    let name                = String(req.body.name || req.body.fullName || "").trim();
    const email             = String(req.body.email || "").trim().toLowerCase();
    const password          = String(req.body.password || "");
    const verificationToken = req.body.verificationToken;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ message: "Enter a valid email.", error: "Enter a valid email." });

    if (!name || name.length < 2) {
      const prefix = email.split('@')[0] || "Student";
      name = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }

    if (!password || password.length < 8)
      return res.status(400).json({ message: "Password must be at least 8 characters.", error: "Password must be at least 8 characters." });

    // Verify OTP token
    const tokenCheck = checkVerificationToken(verificationToken, {
      email,
      purpose: "email_verified",
    });
    if (!tokenCheck.valid) {
      return res.status(400).json({
        message: tokenCheck.message,
        error: tokenCheck.message,
      });
    }

    const existing = await User.findOne({ email });

    if (existing) {
      if (existing.provider === "google")
        return res.status(409).json({
          message: "This email is linked to a Google account. Use 'Continue with Google' to sign in.",
          error: "This email is linked to a Google account. Use 'Continue with Google' to sign in."
        });
      return res.status(409).json({ message: "Email already registered.", error: "Email already registered." });
    }

    const passwordHash = password ? await bcrypt.hash(password, 12) : null;

    // Any client-provided role or portal is strictly ignored.
    // Self-registration is strictly for students only.
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "student",
      provider: "local",
      emailVerified: true
    });

    const token = createToken(user._id.toString(), user.role, user.tokenVersion || 1);
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      message: "Registration successful!",
      token,
      user:    safeUser(user),
      next:    "/onboarding"
    });

  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ message: "Email already registered.", error: "Email already registered." });
    console.error("Register error:", err.message);
    res.status(500).json({ message: "Registration failed.", error: "Registration failed." });
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
export function roleToPortal(role) {
  if (role === "admin" || role === "superadmin") return "admin";
  if (role === "verifier") return "verifier";
  if (role === "provider") return "provider";
  return "student";
}

// Track failed password attempts for staff emails:
// Map<email, { count: number, firstAttemptAt: number, lockedUntil: number | null }>
export const staffLoginAttempts = new Map();

function cleanOldStaffAttempts() {
  const now = Date.now();
  for (const [email, record] of staffLoginAttempts.entries()) {
    if (record.lockedUntil && now > record.lockedUntil) {
      staffLoginAttempts.delete(email);
    } else if (!record.lockedUntil && now - record.firstAttemptAt > 15 * 60 * 1000) {
      staffLoginAttempts.delete(email);
    }
  }
}
const cleanupInterval = setInterval(cleanOldStaffAttempts, 5 * 60 * 1000);
if (cleanupInterval && typeof cleanupInterval.unref === "function") {
  cleanupInterval.unref();
}

// ─── Email + password: LOGIN ──────────────────────────────────────────────────
router.post("/login", authLimiter, async (req, res) => {
  try {
    const email    = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const portal   = req.body.portal ? String(req.body.portal).trim().toLowerCase() : null;

    // 1. Check if email is currently locked out
    const lockRecord = staffLoginAttempts.get(email);
    if (lockRecord && lockRecord.lockedUntil && Date.now() < lockRecord.lockedUntil) {
      const retryAfterSeconds = Math.ceil((lockRecord.lockedUntil - Date.now()) / 1000);
      return res.status(429).json({
        message: `Too many failed login attempts. Account temporarily locked for 15 minutes. Please try again in ${retryAfterSeconds} seconds.`,
        error: "Account temporarily locked.",
        retryAfterSeconds
      });
    }

    const user = await User.findOne({ email });

    const isGoogleOnly = user && !user.passwordHash;
    const passwordMatches = user && user.passwordHash && (await bcrypt.compare(password, user.passwordHash));

    // 2. Authentication failure check
    if (!user || !passwordMatches || isGoogleOnly) {
      // Check if user has a pending access request with correct password
      if (!user) {
        const pendingReq = await AccessRequest.findOne({ email, status: "pending" }).select("+passwordHash");
        if (pendingReq && pendingReq.passwordHash) {
          const reqPwMatches = await bcrypt.compare(password, pendingReq.passwordHash);
          if (reqPwMatches) {
            return res.status(403).json({
              code: "access_pending",
              error: "Your request is waiting for approval. We will email you.",
              message: "Your request is waiting for approval. We will email you."
            });
          }
        }
      }

      const isStaff = (user && ["provider", "verifier", "admin", "superadmin"].includes(user.role)) ||
                      (portal && ["provider", "verifier", "admin"].includes(portal));

      if (isStaff) {
        const now = Date.now();
        const rec = staffLoginAttempts.get(email) || { count: 0, firstAttemptAt: now, lockedUntil: null };
        if (now - rec.firstAttemptAt > 15 * 60 * 1000) {
          rec.count = 0;
          rec.firstAttemptAt = now;
        }
        rec.count += 1;

        if (rec.count >= 5) {
          rec.lockedUntil = now + 15 * 60 * 1000;
          staffLoginAttempts.set(email, rec);

          await AuditLog.create({
            action: "login.lockout",
            targetType: "User",
            targetId: user ? user._id.toString() : null,
            details: { email, portal: portal || null },
            ip: req.ip
          }).catch(() => {});

          return res.status(429).json({
            message: "Too many failed login attempts. Account temporarily locked for 15 minutes.",
            error: "Account temporarily locked.",
            retryAfterSeconds: 900
          });
        }
        staffLoginAttempts.set(email, rec);
      }

      await AuditLog.create({
        action: "login.failed",
        targetType: "User",
        targetId: user ? user._id.toString() : null,
        details: { email, portal: portal || null },
        ip: req.ip
      }).catch(() => {});

      if (isGoogleOnly) {
        return res.status(401).json({
          message: "This account uses Google sign-in. Use 'Continue with Google' instead.",
          error: "This account uses Google sign-in. Use 'Continue with Google' instead."
        });
      }

      return res.status(401).json({
        message: "Incorrect email or password.",
        error: "Incorrect email or password."
      });
    }

    // 3. Check if account is suspended / deactivated
    if (user.role === "deactivated") {
      await AuditLog.create({
        actorId: user._id,
        action: "login.suspended",
        targetType: "User",
        targetId: user._id.toString(),
        details: { email, portal: portal || null },
        ip: req.ip
      }).catch(() => {});

      return res.status(403).json({
        message: "Your account has been suspended. Please contact support.",
        error: "Your account has been suspended. Please contact support.",
        code: "account_suspended"
      });
    }

    // Reset failed login tracking on success
    staffLoginAttempts.delete(email);

    // 4. Portal matching
    const userPortal = roleToPortal(user.role);
    if (portal && portal !== userPortal) {
      await AuditLog.create({
        actorId: user._id,
        action: "login.wrong_portal",
        targetType: "User",
        targetId: user._id.toString(),
        details: { email, portal, userRole: user.role, suggestedPortal: userPortal },
        ip: req.ip
      }).catch(() => {});

      return res.status(403).json({
        message: `This account does not have access to the selected portal.`,
        error: `This account does not have access to the selected portal.`,
        code: "wrong_portal",
        suggestedPortal: userPortal
      });
    }

    // 5. Successful login
    user.lastLoginAt = new Date();
    if (mongoose.connection?.readyState === 1) {
      if (typeof user.save === "function") {
        await user.save().catch(() => {});
      } else if (typeof User.updateOne === "function") {
        await User.updateOne({ _id: user._id }, { lastLoginAt: user.lastLoginAt }).catch(() => {});
      }
    }

    await recordAudit({
      actorId: user._id,
      action: "login.success",
      targetType: "User",
      targetId: user._id.toString(),
      details: { email, portal: portal || userPortal, role: user.role },
      ip: req.ip
    }).catch(() => {});

    const token = createToken(user._id.toString(), user.role, user.tokenVersion || 1);
    const isStaff = ["admin", "superadmin", "provider", "verifier"].includes(user.role);
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: isStaff ? 8 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      message: "Login successful!",
      token,
      user:    safeUser(user)
    });

  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ message: "Login failed.", error: "Login failed." });
  }
});

// ─── GET /auth/verify-invite ──────────────────────────────────────────────────
router.get("/verify-invite", async (req, res) => {
  try {
    const rawToken = req.query.token;
    if (!rawToken) {
      return res.status(400).json({
        ok: false,
        error: "token_missing",
        message: "Invitation token is required."
      });
    }

    const tokenHash = crypto.createHash("sha256").update(String(rawToken).trim()).digest("hex");
    const invitation = await Invitation.findOne({ tokenHash });

    if (!invitation || invitation.usedAt) {
      return res.status(400).json({
        ok: false,
        error: "invalid_or_used",
        message: "This invitation link is invalid or has already been used."
      });
    }

    if (new Date() > new Date(invitation.expiresAt)) {
      return res.status(400).json({
        ok: false,
        error: "expired",
        message: "This invitation link has expired. Please request a new invitation."
      });
    }

    res.json({
      ok: true,
      email: invitation.email,
      role: invitation.role
    });
  } catch (err) {
    console.error("Verify invite error:", err);
    res.status(500).json({ ok: false, error: "server_error", message: "Failed to verify invitation." });
  }
});

// ─── POST /auth/accept-invite ─────────────────────────────────────────────────
router.post("/accept-invite", authLimiter, async (req, res) => {
  try {
    const rawToken = String(req.body.token || "").trim();
    const name = String(req.body.name || req.body.fullName || "").trim();
    const password = String(req.body.password || "");

    if (!rawToken) {
      return res.status(400).json({
        ok: false,
        error: "token_missing",
        message: "Invitation token is required."
      });
    }

    if (name.length < 2) {
      return res.status(400).json({
        ok: false,
        error: "invalid_name",
        message: "Please enter your full name (at least 2 characters)."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        ok: false,
        error: "invalid_password",
        message: "Password must be at least 8 characters long."
      });
    }

    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const invitation = await Invitation.findOne({ tokenHash });

    if (!invitation || invitation.usedAt) {
      return res.status(400).json({
        ok: false,
        error: "invalid_or_used",
        message: "This invitation link is invalid or has already been used."
      });
    }

    if (new Date() > new Date(invitation.expiresAt)) {
      return res.status(400).json({
        ok: false,
        error: "expired",
        message: "This invitation link has expired. Please request a new invitation."
      });
    }

    // Role safety check: Invitations must strictly only be for 'provider' or 'verifier'
    if (!["provider", "verifier"].includes(invitation.role)) {
      return res.status(400).json({
        ok: false,
        error: "invalid_role",
        message: "Unauthorized invitation role."
      });
    }

    const passwordHash = password ? await bcrypt.hash(password, 12) : null;

    let user = await User.findOne({ email: invitation.email });
    if (user) {
      user.name = name;
      user.passwordHash = passwordHash;
      user.role = invitation.role;
      user.emailVerified = true;
      await user.save();
    } else {
      user = await User.create({
        name,
        email: invitation.email,
        passwordHash,
        role: invitation.role,
        provider: "local",
        emailVerified: true
      });
    }

    // Mark invitation as used (one use only)
    invitation.usedAt = new Date();
    await invitation.save();

    await recordAudit({
      actorId: user._id,
      action: "invitation.accepted",
      targetType: "User",
      targetId: user._id.toString(),
      details: {
        email: user.email,
        role: user.role,
        invitationId: invitation._id.toString()
      },
      ip: req.ip
    }).catch(() => {});

    const isStaff = ["admin", "superadmin", "provider", "verifier"].includes(user.role);
    const token = createToken(user._id.toString(), user.role, user.tokenVersion || 1);

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: isStaff ? 8 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000
    });

    res.status(200).json({
      ok: true,
      message: "Account activated successfully!",
      token,
      user: safeUser(user),
      role: user.role
    });
  } catch (err) {
    console.error("Accept invite error:", err);
    res.status(500).json({
      ok: false,
      error: "server_error",
      message: "Failed to accept invitation. Please try again."
    });
  }
});

// ─── Google OAuth: Step 1 — redirect to Google ───────────────────────────────

// Checks that the value is set AND is not a placeholder (contains no spaces/underscores typical of "your_..._here")
function isRealValue(v) {
  if (!v) return false;
  const placeholder = /^your_|_here$|^change_this|^GOCSPX-your|^YOUR_/i;
  return !placeholder.test(v.trim());
}

router.get("/google", googleLimiter, (req, res) => {
  const clientId     = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const missing = [];

  if (!isRealValue(clientId))     missing.push("GOOGLE_CLIENT_ID");
  if (!isRealValue(clientSecret)) missing.push("GOOGLE_CLIENT_SECRET");

  if (missing.length > 0) {
    // Dev-only: log which variables are missing (never log values)
    if (process.env.NODE_ENV !== "production") {
      console.error(
        `[Google OAuth] Missing or placeholder env vars: ${missing.join(", ")}\n` +
        `  → Open backend/.env and set real values from https://console.cloud.google.com\n` +
        `  → Redirect URI to register: ${process.env.BACKEND_URL || "http://localhost:5000"}/api/auth/callback/google`
      );
    }
    return res.redirect(
      `${process.env.CLIENT_ORIGIN || "http://localhost:3000"}/auth.html?error=oauth_not_configured`
    );
  }

  // CSRF state: random token + optional callbackUrl
  const state = crypto.randomBytes(20).toString("hex");
  const callbackUrl = req.query.callbackUrl || "";

  // Store state in httpOnly cookie (10 min TTL)
  res.cookie("oauth_state", JSON.stringify({ state, callbackUrl }), {
    httpOnly: true,
    secure:   process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge:   10 * 60 * 1000
  });

  const params = new URLSearchParams({
    client_id:     process.env.GOOGLE_CLIENT_ID,
    redirect_uri:  backendCallbackUrl(),
    response_type: "code",
    scope:         "openid email profile",
    state,
    access_type:   "offline",
    prompt:        "select_account"
  });

  res.redirect(`${GOOGLE_AUTH_URL}?${params.toString()}`);
});

// ─── Google OAuth: Step 2 — callback from Google ─────────────────────────────
router.get("/callback/google", async (req, res) => {
  const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
  const { code, state: returnedState, error } = req.query;

  // User cancelled or Google returned an error
  if (error) {
    return res.redirect(`${clientOrigin}/auth.html?error=cancelled`);
  }

  // Validate state (CSRF)
  const rawCookie = req.cookies?.oauth_state;
  if (!rawCookie) {
    return res.redirect(`${clientOrigin}/auth.html?error=state_missing`);
  }

  let cookieData;
  try { cookieData = JSON.parse(rawCookie); } catch {
    return res.redirect(`${clientOrigin}/auth.html?error=state_invalid`);
  }

  res.clearCookie("oauth_state");

  if (cookieData.state !== returnedState) {
    return res.redirect(`${clientOrigin}/auth.html?error=state_mismatch`);
  }

  try {
    // Exchange code for tokens (server-side — secret never exposed to browser)
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body:    new URLSearchParams({
        code,
        client_id:     process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri:  backendCallbackUrl(),
        grant_type:    "authorization_code"
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      console.error("Token exchange failed:", tokenData.error_description || tokenData.error);
      return res.redirect(`${clientOrigin}/auth.html?error=token_exchange`);
    }

    // Get Google profile
    const profileRes = await fetch(GOOGLE_INFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = await profileRes.json();

    // Require a verified email
    if (!profile.email_verified) {
      return res.redirect(`${clientOrigin}/auth.html?error=email_not_verified`);
    }

    const { name, email, picture, sub: googleId } = profile;
    const normalEmail = email.toLowerCase();

    // Find or create user
    let user = await User.findOne({ email: normalEmail });
    let isNew = false;

    if (user) {
      // Link Google to an existing email+password account
      if (!user.googleId) {
        user.googleId     = googleId;
        user.avatar       = picture;
        user.emailVerified = true;
        user.provider     = user.passwordHash ? "both" : "google";
        await user.save();
      }
    } else {
      // Brand-new user via Google
      const approvedRequest = await AccessRequest.findOne({ email: normalEmail, status: "approved" }).sort({ updatedAt: -1 });
      const assignedRole = approvedRequest && ["provider", "verifier"].includes(approvedRequest.role)
        ? approvedRequest.role
        : "student";

      user = await User.create({
        name,
        email:         normalEmail,
        googleId,
        role:          assignedRole,
        avatar:        picture,
        emailVerified: true,
        provider:      "google",
        passwordHash:  null    // No password — Google-only account
      });
      isNew = true;
    }

    const token    = createToken(user._id.toString());
    const roleHomeMap = {
      student:    "/dashboard",
      provider:   "/provider",
      verifier:   "/verifier",
      admin:      "/admin",
      superadmin: "/admin"
    };
    const defaultHome = roleHomeMap[user.role] || "/dashboard";

    const redirect = isNew
      ? (user.role === "student" ? "/onboarding" : defaultHome)
      : (cookieData.callbackUrl || defaultHome);

    // Send token to frontend via redirect — never logged, only in URL briefly
    res.redirect(
      `${clientOrigin}/auth.html?token=${encodeURIComponent(token)}&isNew=${isNew}&redirect=${encodeURIComponent(redirect)}`
    );

  } catch (err) {
    console.error("Google callback error:", err.message);
    res.redirect(`${clientOrigin}/auth.html?error=server_error`);
  }
});

// ─── EMAIL VERIFICATION: SEND ────────────────────────────────────────────────
router.post("/verify-email/send", emailVerifyLimiter, async (req, res) => {
  try {
    let email = req.body.email ? String(req.body.email).trim().toLowerCase() : null;
    if (!email && req.headers.cookie) {
      try {
        const parsedCookie = req.cookies?.token;
        if (parsedCookie) {
          const decoded = jwt.verify(parsedCookie, process.env.JWT_SECRET);
          if (decoded.userId) {
            const u = await User.findById(decoded.userId);
            if (u) email = u.email;
          }
        }
      } catch {}
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Valid email address is required.", message: "Valid email address is required." });
    }

    const result = await sendEmailVerifyOtp({ email, ip: req.ip });
    if (!result.ok) {
      return res.status(result.status).json({
        error: result.error,
        message: result.message,
        ...(result.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: result.retryAfterSeconds }
          : {}),
      });
    }

    return res.json({
      ok: true,
      message: result.message,
      expiresInSeconds: result.expiresInSeconds,
      resendAfterSeconds: result.resendAfterSeconds,
    });
  } catch (err) {
    console.error("Verify email send error:", err.message);
    return res.status(500).json({ error: "Failed to send verification email.", message: "Failed to send verification email." });
  }
});

// ─── EMAIL VERIFICATION: CONFIRM ─────────────────────────────────────────────
router.post("/verify-email/confirm", emailVerifyLimiter, async (req, res) => {
  try {
    const code = String(req.body.code || "").trim();
    let email = req.body.email ? String(req.body.email).trim().toLowerCase() : null;

    if (!code || code.length !== 6) {
      return res.status(400).json({ error: "Valid 6-digit code is required.", message: "Valid 6-digit code is required." });
    }

    if (!email && req.headers.cookie) {
      try {
        const parsedCookie = req.cookies?.token;
        if (parsedCookie) {
          const decoded = jwt.verify(parsedCookie, process.env.JWT_SECRET);
          if (decoded.userId) {
            const u = await User.findById(decoded.userId);
            if (u) email = u.email;
          }
        }
      } catch {}
    }

    if (!email) {
      return res.status(400).json({ error: "Email is required.", message: "Email is required." });
    }

    const result = await verifyEmailVerifyOtp({ email, code });
    if (!result.verified) {
      return res.status(result.status).json({
        error: result.error,
        message: result.message,
        ...(result.attemptsRemaining !== undefined
          ? { attemptsRemaining: result.attemptsRemaining }
          : {}),
      });
    }

    const user = await User.findOne({ email });
    if (user) {
      user.emailVerified = true;
      await user.save();
      await recordAudit({
        actorId: user._id,
        action: "user.email_verified",
        targetType: "User",
        targetId: user._id.toString(),
        ip: req.ip
      }).catch(() => {});
    }

    return res.json({
      ok: true,
      message: "Email verified successfully."
    });
  } catch (err) {
    console.error("Verify email confirm error:", err.message);
    return res.status(500).json({ error: "Failed to verify email.", message: "Failed to verify email." });
  }
});

// ─── FORGOT PASSWORD ─────────────────────────────────────────────────────────
router.post("/forgot-password", forgotLimiter, async (req, res) => {
  try {
    let email = String(req.body.email || "").trim().toLowerCase();
    // Normalize accidental typos like .ocm -> .com
    email = email.replace(/@gmail\.ocm$/i, "@gmail.com").replace(/\.ocm$/i, ".com");

    const uniformResponse = {
      ok: true,
      message: "If an account with that email exists, password reset instructions have been sent."
    };

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.json(uniformResponse);
    }

    let user = await User.findOne({ email });

    // If user record doesn't exist yet, check if there is an approved access request
    if (!user) {
      const approvedReq = await AccessRequest.findOne({ email, status: "approved" });
      if (approvedReq) {
        user = await User.create({
          name: approvedReq.name,
          email: approvedReq.email,
          role: approvedReq.role,
          emailVerified: true,
          provider: "local",
          status: "active",
        });
        if (approvedReq.role === "provider") {
          await ProviderProfile.create({
            userId: user._id,
            organization: approvedReq.organization || "Independent Provider",
            verified: true,
          }).catch(() => {});
        }
      } else {
        return res.json(uniformResponse);
      }
    }

    if (user.provider === "google" && !user.passwordHash && (!req.body.portal || req.body.portal === "student")) {
      await sendGoogleSignInNoticeEmail(user.email, { name: user.name, loginUrl: "/login" });
      return res.json(uniformResponse);
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    await PasswordResetToken.deleteMany({ userId: user._id, consumedAt: null });
    await PasswordResetToken.create({
      userId: user._id,
      email: user.email,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000) // 1 hour
    });

    const { frontendUrl } = getMailConfig();
    const portal = req.body.portal ? String(req.body.portal).trim().toLowerCase() : "";
    const portalParam = portal ? `&portal=${encodeURIComponent(portal)}` : "";
    const resetLink = `${frontendUrl}/login?resetToken=${rawToken}${portalParam}`;

    await sendPasswordResetEmail(user.email, {
      name: user.name,
      resetLink,
      expiresHours: 1,
    });

    await recordAudit({
      actorId: null,
      action: "password.reset_requested",
      targetType: "User",
      targetId: user._id.toString(),
      details: { email: user.email },
      ip: req.ip
    }).catch(() => {});

    res.json(uniformResponse);
  } catch (err) {
    console.error("Forgot password error:", err.message);
    res.status(500).json({ error: "Failed to process password reset request." });
  }
});

// ─── RESET PASSWORD ──────────────────────────────────────────────────────────
router.post("/reset-password", async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    const password = String(req.body.password || "");

    if (!token) {
      return res.status(400).json({ error: "Reset token is required.", code: "token_missing" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters.", code: "password_too_short" });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const tokenRecord = await PasswordResetToken.findOne({
      tokenHash,
      consumedAt: null,
      expiresAt: { $gt: new Date() }
    });

    if (!tokenRecord) {
      return res.status(400).json({ error: "Invalid or expired password reset token.", code: "invalid_token" });
    }

    const user = await User.findById(tokenRecord.userId);
    if (!user) {
      return res.status(400).json({ error: "User account not found.", code: "user_not_found" });
    }

    const passwordHash = password ? await bcrypt.hash(password, 12) : null;
    user.passwordHash = passwordHash;
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    await user.save();

    tokenRecord.consumedAt = new Date();
    await tokenRecord.save();

    await sendPasswordChangedEmail(user.email, { name: user.name });

    await recordAudit({
      actorId: user._id,
      action: "password.reset_completed",
      targetType: "User",
      targetId: user._id.toString(),
      details: { email: user.email },
      ip: req.ip
    }).catch(() => {});

    res.json({
      ok: true,
      message: "Password reset successfully. Please sign in with your new password."
    });
  } catch (err) {
    console.error("Reset password error:", err.message);
    res.status(500).json({ error: "Failed to reset password." });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get("/me", requireAuth, async (req, res) => {
  const user = await User.findById(req.userId).select("-passwordHash");
  if (!user) return res.status(404).json({ message: "User not found." });
  res.json({ user: safeUser(user) });
});

export default router;
