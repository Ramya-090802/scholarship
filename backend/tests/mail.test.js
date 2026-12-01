/**
 * Comprehensive Unit & Integration Test Suite for Centralized Mail, Templates, OTP & Verification Tokens
 * Run with: npm test (inside backend/)
 */

import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";

import User from "../models/User.js";
import OtpCode from "../models/OtpCode.js";
import AccessRequest from "../models/AccessRequest.js";
import Notification from "../models/Notification.js";
import NotificationPreference from "../models/NotificationPreference.js";
import Scholarship from "../models/Scholarship.js";
import SavedScholarship from "../models/SavedScholarship.js";

import authRoutes, { createToken } from "../routes/authRoutes.js";
import publicRoutes from "../routes/publicRoutes.js";
import studentRoutes from "../routes/studentRoutes.js";
import adminRoutes from "../routes/adminRoutes.js";

import { notify } from "../services/notify.js";
import { runDeadlineRemindersJob, runCleanupExpiredTokensJob } from "../cron/jobs.js";

import {
  OTP_PURPOSES,
  OTP_PURPOSE_SETTINGS,
  emailTemplates,
  createMemoryTransport,
  setTestTransport,
  resetTestTransport,
  sendEmail,
  sendTemplatedEmail,
  sendOtp,
  verifyOtp,
  invalidateOtps,
  signVerificationToken,
  checkVerificationToken,
  sendAwardStatusEmail,
  sendContactEmails,
  sendNewsletterConfirmationEmail,
  cleanupExpiredMailRecords,
} from "../src/utils/mail.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, "..");

let mongoServer;
let app;
let memTransport;

function buildTestApp() {
  const expressApp = express();
  expressApp.use(cookieParser());
  expressApp.use(express.json());
  expressApp.use("/api/auth", authRoutes);
  expressApp.use("/api/v1/auth", authRoutes);
  expressApp.use("/api/public", publicRoutes);
  expressApp.use("/api/v1/public", publicRoutes);
  expressApp.use("/api/student", studentRoutes);
  expressApp.use("/api/v1/student", studentRoutes);
  expressApp.use("/api/admin", adminRoutes);
  expressApp.use("/api/v1/admin", adminRoutes);
  return expressApp;
}

function extractOtpFromEmail(emailObj) {
  const textMatch = String(emailObj?.text || "").match(/\b(\d{6})\b/);
  return textMatch ? textMatch[1] : null;
}

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_for_mail_suite_123456";
  process.env.MAIL_RETRY_DELAY_MS = "1";
  process.env.FRONTEND_URL = "http://localhost:3000";
  process.env.SUPPORT_EMAIL = "support@scholarshipnavigator.ai";

  const systemMongod = "C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe";
  const createOpts = fs.existsSync(systemMongod)
    ? { binary: { systemBinary: systemMongod } }
    : {};
  mongoServer = await MongoMemoryServer.create(createOpts);
  await mongoose.connect(mongoServer.getUri());
  app = buildTestApp();
  memTransport = createMemoryTransport();
  setTestTransport(memTransport);
});

after(async () => {
  resetTestTransport();
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  memTransport.clear();
  setTestTransport(memTransport);
  await Promise.all([
    User.deleteMany({}),
    OtpCode.deleteMany({}),
    AccessRequest.deleteMany({}),
    Notification.deleteMany({}),
    NotificationPreference.deleteMany({}),
    Scholarship.deleteMany({}),
    SavedScholarship.deleteMany({}),
  ]);
});

// ---------------------------------------------------------------------------
// 1. Architecture Rule: nodemailer & OTP logic exist ONLY in src/utils/mail.js
// ---------------------------------------------------------------------------
test("architecture: only backend/src/utils/mail.js imports nodemailer or generates/hashes OTPs", () => {
  const allJsFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "uploads" || entry.name === "tests") {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        allJsFiles.push(fullPath);
      }
    }
  }
  walk(backendRoot);

  const allowedMailFile = path.normalize(path.join(backendRoot, "src", "utils", "mail.js"));
  const nodemailerImporters = [];
  const otpCryptoCallers = [];

  for (const filePath of allJsFiles) {
    const content = fs.readFileSync(filePath, "utf8");
    const norm = path.normalize(filePath);
    if (/['"]nodemailer['"]/.test(content)) {
      nodemailerImporters.push(norm);
    }
    if (/(randomInt|createHmac|timingSafeEqual)/.test(content) && !norm.endsWith("audit.js")) {
      otpCryptoCallers.push(norm);
    }
  }

  assert.deepEqual(nodemailerImporters, [allowedMailFile]);
  assert.deepEqual(otpCryptoCallers, [allowedMailFile]);
});

// ---------------------------------------------------------------------------
// 2. Email Templates: render, XSS escaping, no secrets, no tracking pixels
// ---------------------------------------------------------------------------
test("templates: every template renders subject/html/text, escapes user HTML, excludes secrets and pixels", () => {
  const xssPayload = `<script>alert("xss")</script> & 'quoted'`;
  const fakeBankNumber = "998877665544";
  const samples = {
    otpCode: { code: "042199", purpose: "access_request", role: "verifier" },
    passwordResetLink: { name: xssPayload, resetLink: "http://localhost:3000/login?resetToken=tok123" },
    googleSignInNotice: { name: xssPayload, loginUrl: "/login" },
    passwordChanged: { name: xssPayload },
    welcome: { name: xssPayload, role: "student", dashboardUrl: "/dashboard" },
    accessRequestReceived: { name: xssPayload, role: "provider", organization: xssPayload, position: "Dean" },
    newAccessRequestSupport: { name: xssPayload, email: "req@univ.edu", role: "verifier", organization: xssPayload, position: "Officer", message: xssPayload, adminUrl: "/admin" },
    accessRequestApproved: { name: xssPayload, role: "provider", portalUrl: "http://localhost:3000/login?portal=provider" },
    accessRequestRejected: { name: xssPayload, role: "verifier", note: xssPayload },
    invitation: { email: "invite@univ.edu", role: "verifier", inviteUrl: "http://localhost:3000/login?invite=abc", inviterName: xssPayload },
    applicationStatusUpdate: { name: xssPayload, scholarshipTitle: xssPayload, status: "approved", message: xssPayload },
    documentReviewed: { name: xssPayload, documentType: "income_certificate", decision: "reupload_requested", note: xssPayload, correctedValues: [{ field: "income", verifiedValue: "210000" }] },
    deadlineReminder: { name: xssPayload, scholarshipTitle: xssPayload, daysLeft: 3 },
    newMatchingScholarship: { name: xssPayload, scholarshipTitle: xssPayload, amount: "₹75,000", deadline: "2027-03-31" },
    awardStatus: { name: xssPayload, scholarshipTitle: xssPayload, status: "paid", amount: "₹75,000", reference: "UTR-1234", bankAccountNumber: fakeBankNumber },
    contactReceived: { name: xssPayload, subject: xssPayload },
    contactSupportNotification: { name: xssPayload, email: "user@edu.in", subject: xssPayload, message: xssPayload },
    newsletterConfirmed: { email: "sub@edu.in" },
    accountDeletionRequested: { name: xssPayload, cancelUrl: "http://localhost:3000/login?cancel=1", scheduledDate: "2027-01-15" },
    dataExportReady: { name: xssPayload, downloadUrl: "/dashboard/profile", expiresHours: 24 },
    notificationGeneric: { title: xssPayload, message: xssPayload, link: "/dashboard", isSecurity: false },
  };

  for (const [name, renderer] of Object.entries(emailTemplates)) {
    const sampleData = samples[name];
    assert.ok(sampleData, `Missing test sample for template: ${name}`);
    const rendered = renderer(sampleData);

    assert.ok(rendered.subject && rendered.subject.length > 3, `${name} missing subject`);
    assert.ok(rendered.html && rendered.html.includes("Scholarship Navigator AI"), `${name} missing product name in HTML`);
    assert.ok(rendered.text && rendered.text.includes("Scholarship Navigator AI"), `${name} missing product name in text`);

    assert.ok(!rendered.html.includes("<script>"), `${name} failed to escape <script> tag`);
    assert.ok(!/<img\b/i.test(rendered.html), `${name} must not contain tracking pixel <img> tags`);
    assert.ok(!rendered.html.includes(process.env.JWT_SECRET), `${name} leaked JWT_SECRET`);
    assert.ok(!rendered.html.includes(fakeBankNumber), `${name} leaked bank account number`);
    assert.ok(!rendered.text.includes(fakeBankNumber), `${name} leaked bank account number in text`);
  }

  // Non-essential vs essential footer wording
  const promo = emailTemplates.newsletterConfirmed({ email: "a@b.com" });
  assert.match(promo.html, /unsubscribe|notification preferences/i);
  const otp = emailTemplates.otpCode({ code: "123456", purpose: "register" });
  assert.match(otp.html, /cannot be turned off/i);
});

// ---------------------------------------------------------------------------
// 3. Sending: non-throwing failures, retries on transient errors, prod behavior
// ---------------------------------------------------------------------------
test("sendEmail: retries transient failures up to 2 times and never throws on transport failure", async () => {
  let attempts = 0;
  setTestTransport({
    async sendMail(opts) {
      attempts += 1;
      if (attempts < 3) {
        const err = new Error("Transient reset");
        err.code = "ECONNRESET";
        throw err;
      }
      return { messageId: "recovered-id", accepted: [opts.to] };
    },
  });

  const recovered = await sendEmail({
    to: "retry@example.com",
    subject: "Retry Success",
    html: "<p>hello</p>",
    text: "hello",
  });
  assert.equal(attempts, 3);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.messageId, "recovered-id");

  // Always failing transport returns error object without throwing
  let failAttempts = 0;
  setTestTransport({
    async sendMail() {
      failAttempts += 1;
      const err = new Error("Timeout");
      err.code = "ETIMEDOUT";
      throw err;
    },
  });

  const failed = await sendEmail({
    to: "fail@example.com",
    subject: "Failure Test",
    html: "<p>fail</p>",
    text: "fail",
  });
  assert.equal(failAttempts, 3);
  assert.equal(failed.ok, false);
  assert.equal(failed.code, "ETIMEDOUT");
});

// ---------------------------------------------------------------------------
// 4. OTP Lifecycle: hash storage, verify, 5 attempts, expiry, cooldown, rotation
// ---------------------------------------------------------------------------
test("OTP core: stored hashed, verifies, enforces 5 attempts, expiry, 60s cooldown, invalidation, and no code leaks", async () => {
  assert.ok(OTP_PURPOSES.REGISTRATION);
  assert.ok(OTP_PURPOSES.ACCESS_REQUEST);
  assert.ok(OTP_PURPOSES.EMAIL_CHANGE);
  assert.ok(OTP_PURPOSES.PASSWORD_RESET);
  assert.equal(OTP_PURPOSE_SETTINGS[OTP_PURPOSES.REGISTRATION].blockIfAccountExists, true);

  const email = "student.otp@example.com";
  const sendRes = await sendOtp({ email, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(sendRes.ok, true);
  assert.equal(sendRes.code, undefined); // never return code
  assert.equal(memTransport.sent.length, 1);

  const sentCode = extractOtpFromEmail(memTransport.sent[0]);
  assert.match(sentCode, /^\d{6}$/);

  // Stored value is HMAC hash, not plaintext code
  const stored = await OtpCode.findOne({ email, purpose: OTP_PURPOSES.REGISTRATION }).lean();
  assert.ok(stored);
  assert.notEqual(stored.codeHash, sentCode);
  assert.equal(stored.codeHash.length, 64);

  // Resend before 60s returns cooldown with retryAfterSeconds
  const tooSoon = await sendOtp({ email, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.status, 429);
  assert.ok(tooSoon.retryAfterSeconds > 0 && tooSoon.retryAfterSeconds <= 60);

  // 4 wrong attempts decrement attemptsLeft, 5th invalidates the code
  const wrongCode = sentCode === "000000" ? "111111" : "000000";
  for (let i = 1; i <= 4; i++) {
    const bad = await verifyOtp({ email, code: wrongCode, purpose: OTP_PURPOSES.REGISTRATION });
    assert.equal(bad.verified, false);
    assert.equal(bad.attemptsLeft, 5 - i);
  }
  const fifth = await verifyOtp({ email, code: wrongCode, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(fifth.verified, false);
  assert.equal(fifth.attemptsLeft, 0);
  assert.equal(fifth.reason, "max_attempts_exceeded");

  // Even the right code fails once invalidated on 5th wrong attempt
  const afterMax = await verifyOtp({ email, code: sentCode, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(afterMax.verified, false);

  // Rewind timestamp and issue new code -> verify old code invalidated when a newer one is issued
  const email2 = "rotate@example.com";
  await sendOtp({ email: email2, purpose: OTP_PURPOSES.REGISTRATION });
  const firstCode = extractOtpFromEmail(memTransport.sent[1]);
  await OtpCode.collection.updateMany(
    { email: email2 },
    { $set: { createdAt: new Date(Date.now() - 65000) } }
  );
  const rotatedSend = await sendOtp({ email: email2, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(rotatedSend.ok, true);
  const secondCode = extractOtpFromEmail(memTransport.sent[2]);

  const oldVerify = await verifyOtp({ email: email2, code: firstCode, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(oldVerify.verified, false);
  const newVerify = await verifyOtp({ email: email2, code: secondCode, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(newVerify.verified, true);
  assert.ok(newVerify.verificationToken);

  // Enforce 5 sends/hour per email limit
  const emailLimit = "hourly@example.com";
  for (let i = 0; i < 5; i++) {
    const r = await sendOtp({ email: emailLimit, purpose: OTP_PURPOSES.REGISTRATION });
    assert.equal(r.ok, true);
    await OtpCode.collection.updateMany(
      { email: emailLimit },
      { $set: { createdAt: new Date(Date.now() - 65000) } }
    );
  }
  const sixth = await sendOtp({ email: emailLimit, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(sixth.ok, false);
  assert.equal(sixth.status, 429);
  assert.equal(sixth.reason, "rate_limited");

  // Expired code fails
  const email3 = "expired@example.com";
  await sendOtp({ email: email3, purpose: OTP_PURPOSES.REGISTRATION });
  const expCode = extractOtpFromEmail(memTransport.sent[memTransport.sent.length - 1]);
  await OtpCode.updateMany({ email: email3 }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const expRes = await verifyOtp({ email: email3, code: expCode, purpose: OTP_PURPOSES.REGISTRATION });
  assert.equal(expRes.verified, false);
  assert.equal(expRes.reason, "expired_or_missing");

  // Production mode never logs OTP codes
  const origEnv = process.env.NODE_ENV;
  const origLog = console.log;
  const loggedLines = [];
  console.log = (...args) => loggedLines.push(args.join(" "));
  try {
    process.env.NODE_ENV = "production";
    await sendOtp({ email: "prod@example.com", purpose: OTP_PURPOSES.REGISTRATION });
    const prodCode = extractOtpFromEmail(memTransport.sent[memTransport.sent.length - 1]);
    assert.ok(prodCode);
    assert.equal(loggedLines.some((l) => l.includes(prodCode)), false);
  } finally {
    console.log = origLog;
    process.env.NODE_ENV = origEnv;
  }

  // Invalidate helper & cleanup
  await invalidateOtps("prod@example.com", OTP_PURPOSES.REGISTRATION);
  const cleanup = await cleanupExpiredMailRecords(new Date(Date.now() + 3 * 60 * 60 * 1000));
  assert.ok(cleanup.deletedOtps >= 1);
});

// ---------------------------------------------------------------------------
// 5. Verification Tokens: email, purpose, role binding & expiry
// ---------------------------------------------------------------------------
test("verification tokens enforce email, purpose, role, and expiration", () => {
  const token = signVerificationToken({
    email: "Dean@Univ.edu",
    purpose: "access_request_email",
    role: "verifier",
  });

  assert.equal(
    checkVerificationToken(token, { email: "dean@univ.edu", purpose: "access_request_email", role: "verifier" }).valid,
    true
  );
  assert.equal(
    checkVerificationToken(token, { email: "other@univ.edu", purpose: "access_request_email", role: "verifier" }).reason,
    "email_mismatch"
  );
  assert.equal(
    checkVerificationToken(token, { email: "dean@univ.edu", purpose: "email_verified" }).reason,
    "purpose_mismatch"
  );
  assert.equal(
    checkVerificationToken(token, { email: "dean@univ.edu", purpose: "access_request_email", role: "provider" }).reason,
    "role_mismatch"
  );

  const expiredToken = jwt.sign(
    { email: "dean@univ.edu", purpose: "email_verified" },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  assert.equal(checkVerificationToken(expiredToken, { email: "dean@univ.edu", purpose: "email_verified" }).reason, "token_expired");
});

// ---------------------------------------------------------------------------
// 6. Supertest Integration Tests for Auth, Access Requests, Forgot Password, Student & Notifications
// ---------------------------------------------------------------------------
test("endpoints: student register with OTP -> access request with OTP & admin approval -> forgot/reset password -> email change", async () => {
  // A. Register student with OTP
  const stuEmail = "new.student@example.com";
  const otpSendRes = await request(app)
    .post("/api/auth/otp/send")
    .send({ email: stuEmail })
    .expect(200);
  assert.equal(otpSendRes.body.ok, true);
  assert.equal(otpSendRes.body.code, undefined);

  const regCode = extractOtpFromEmail(memTransport.sent[0]);
  const otpVerifyRes = await request(app)
    .post("/api/auth/otp/verify")
    .send({ email: stuEmail, code: regCode })
    .expect(200);
  assert.ok(otpVerifyRes.body.verificationToken);

  const regRes = await request(app)
    .post("/api/auth/register")
    .send({
      name: "New Student",
      email: stuEmail,
      password: "Password123",
      verificationToken: otpVerifyRes.body.verificationToken,
    })
    .expect(201);
  assert.ok(regRes.body.token);
  assert.equal(regRes.body.user.email, stuEmail);

  // Duplicate OTP send for existing account returns 409
  await request(app).post("/api/auth/otp/send").send({ email: stuEmail }).expect(409);

  // B. Access Request with OTP -> Admin Review Approval
  const reqEmail = "dean.verifier@univ.edu";
  await request(app)
    .post("/api/v1/auth/otp/send")
    .send({ email: reqEmail, purpose: "access_request", role: "verifier" })
    .expect(200);
  const reqCode = extractOtpFromEmail(memTransport.sent[1]);
  const reqOtpVerify = await request(app)
    .post("/api/v1/auth/otp/verify")
    .send({ email: reqEmail, code: reqCode, purpose: "access_request", role: "verifier" })
    .expect(200);

  const accessRes = await request(app)
    .post("/api/v1/public/access-requests")
    .send({
      requestedRole: "verifier",
      fullName: "Dean Verifier",
      email: reqEmail,
      organizationName: "State Univ",
      message: "Need verifier portal access for verification.",
      password: "Password123",
      consent: true,
      verificationToken: reqOtpVerify.body.verificationToken,
    })
    .expect(201);
  assert.equal(accessRes.body.ok, true);

  // Should have dispatched requester confirmation + support notification
  assert.ok(memTransport.sent.some((m) => m.to === reqEmail && m.subject.includes("Access Request Received")));
  assert.ok(memTransport.sent.some((m) => m.to === process.env.SUPPORT_EMAIL && m.subject.includes("New Access Request")));

  // Admin approves access request
  const adminUser = await User.create({
    name: "Super Admin",
    email: "admin@system.gov.in",
    role: "superadmin",
    emailVerified: true,
  });
  const adminToken = createToken(adminUser);

  memTransport.clear();
  await request(app)
    .post(`/api/admin/access-requests/${accessRes.body.requestId}/review`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ decision: "approved" })
    .expect(200);
  // Allow background email promise microtask to settle
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(memTransport.sent.some((m) => m.to === reqEmail && m.subject.includes("approved")));

  // C. Forgot password + Reset password
  memTransport.clear();
  await request(app)
    .post("/api/auth/forgot-password")
    .send({ email: stuEmail })
    .expect(200);
  const resetEmail = memTransport.sent.find((m) => m.to === stuEmail && m.subject.includes("Reset Your Password"));
  assert.ok(resetEmail);
  const tokenMatch = resetEmail.text.match(/resetToken=([a-f0-9]+)/);
  assert.ok(tokenMatch);

  await request(app)
    .post("/api/auth/reset-password")
    .send({ token: tokenMatch[1], password: "NewPassword123" })
    .expect(200);
  assert.ok(memTransport.sent.some((m) => m.to === stuEmail && m.subject.includes("Password Was Changed")));

  // D. Student email change OTP flow (login with new password after tokenVersion bump)
  memTransport.clear();
  const loginAfterReset = await request(app)
    .post("/api/auth/login")
    .send({ email: stuEmail, password: "NewPassword123", portal: "student" })
    .expect(200);
  const stuToken = loginAfterReset.body.token;
  const newStuEmail = "updated.student@example.com";
  await request(app)
    .post("/api/student/account/email")
    .set("Authorization", `Bearer ${stuToken}`)
    .send({ newEmail: newStuEmail })
    .expect(200);
  const changeCode = extractOtpFromEmail(memTransport.sent[0]);
  await request(app)
    .post("/api/student/account/email/confirm")
    .set("Authorization", `Bearer ${stuToken}`)
    .send({ newEmail: newStuEmail, code: changeCode })
    .expect(200);
  const updatedUser = await User.findById(regRes.body.user.id).lean();
  assert.equal(updatedUser.email, newStuEmail);
});

// ---------------------------------------------------------------------------
// 7. Notifications, Deadline Cron, Awards, Contact & Newsletter Helpers
// ---------------------------------------------------------------------------
test("notify, cron reminders, award emails, contact & newsletter work cleanly with preferences", async () => {
  const student = await User.create({
    name: "Scholar Test",
    email: "scholar@example.com",
    role: "student",
    emailVerified: true,
  });

  // Opt out of application_updates email
  await NotificationPreference.create({
    userId: student._id,
    key: "application_updates",
    inApp: true,
    email: false,
  });

  const nonSecurityRes = await notify({
    userId: student._id,
    key: "application_updates",
    title: "Application Updated",
    message: "Status moved to under review.",
  });
  assert.equal(nonSecurityRes.deliveredInApp, true);
  assert.equal(nonSecurityRes.deliveredEmail, false);

  // Security notifications cannot be turned off
  const secRes = await notify({
    userId: student._id,
    key: "security",
    title: "Password Changed",
    message: "Your password changed.",
  });
  assert.equal(secRes.deliveredEmail, true);

  // Deadline reminders cron job
  const deadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const sch = await Scholarship.create({
    title: "National STEM Grant",
    provider: "Ministry",
    description: "Merit scholarship for STEM students.",
    amount: 50000,
    status: "published",
    deadline,
  });
  await SavedScholarship.create({ userId: student._id, scholarshipId: sch._id });
  const jobStats = await runDeadlineRemindersJob();
  assert.equal(jobStats.remindersSent, 1);

  // Direct template wrappers: award, contact, newsletter
  await sendAwardStatusEmail("scholar@example.com", {
    name: "Scholar",
    scholarshipTitle: "National STEM Grant",
    status: "paid",
    amount: "₹50,000",
    reference: "UTR-99",
    bankAccountNumber: "123456789012",
  });
  await sendContactEmails({ name: "Scholar", email: "scholar@example.com", subject: "Question", message: "Help please" });
  await sendNewsletterConfirmationEmail("scholar@example.com", { email: "scholar@example.com" });

  assert.ok(memTransport.sent.some((m) => m.subject.includes("Disbursed") && !m.html.includes("123456789012")));
  assert.ok(memTransport.sent.some((m) => m.subject.includes("[Support Contact]")));
  assert.ok(memTransport.sent.some((m) => m.subject.includes("Subscribed")));

  const cleanupRes = await runCleanupExpiredTokensJob();
  assert.equal(typeof cleanupRes.deletedOtps, "number");
});
