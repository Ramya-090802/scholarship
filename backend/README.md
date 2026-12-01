# Scholarship Navigator AI - Backend Documentation

This document covers the complete backend architecture, endpoints across all four portals (Student, Provider, Verifier, Superadmin), permissions, security policies, data-visibility matrices, migrations, and test suites.

---

## 1. Portal Endpoint Reference

### A. Student Portal (`/api/student/*`, `/api/v1/student/*`)
All student endpoints require `requireAuth` + `requireRole('student')`. Responses are private (`Cache-Control: private, no-store`).

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/student/dashboard` | Complete Overview screen payload (completion, stats, recommended, deadlines) |
| `GET` | `/api/student/counters` | Lightweight badges (unread notifications, action-needed items) |
| `GET` | `/api/student/scholarships` | Paginated "My Scholarships" list (`tab=matched\|saved\|applied`) |
| `POST` | `/api/student/saved-scholarships` | Bookmark a published scholarship (`{ scholarshipId }`) |
| `DELETE` | `/api/student/saved-scholarships/:id` | Remove a saved scholarship |

### B. Provider Portal (`/api/provider/*`, `/api/v1/provider/*`)
Requires `requireAuth` + `requireRole('provider', 'admin', 'superadmin')`. Scoped strictly to the provider's own scholarships.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/provider/profile` | Read organization profile and verification state |
| `PUT` | `/api/provider/profile` | Update organization details (type, website, address, contact) |
| `GET` | `/api/provider/dashboard` | 30s cached operational dashboard (applicants by status, deadlines, funds) |
| `POST` | `/api/provider/scholarships` | Create a draft scholarship |
| `PUT` | `/api/provider/scholarships/:id` | Update draft/rejected, or submit pending version for published scholarship |
| `POST` | `/api/provider/scholarships/:id/submit`| Submit draft scholarship for administrator approval |
| `POST` | `/api/provider/scholarships/:id/close` | Close published scholarship with applicant notification |
| `POST` | `/api/provider/scholarships/:id/duplicate`| Clone scholarship into a new draft |
| `DELETE` | `/api/provider/scholarships/:id` | Delete draft scholarship (only if 0 applications exist) |
| `POST` | `/api/provider/rules/validate` | Stateless Zod & logical rule validator |
| `POST` | `/api/provider/rules/preview` | Stateless dry-run evaluation of rules against sample profile |
| `GET` | `/api/provider/applications` | Paginated applications list adhering to provider-safe allowlist |
| `GET` | `/api/provider/applications/:id` | Application detail (contact details redacted until approved/awarded) |
| `POST` | `/api/provider/applications/:id/shortlist`| Toggle `shortlisted: true/false` |
| `POST` | `/api/provider/applications/:id/notes` | Add internal reviewer note (hidden from student) |
| `GET` | `/api/provider/applications/:id/notes` | List internal reviewer notes |
| `POST` | `/api/provider/applications/bulk-status` | Bulk update application statuses (max 100 per call) |
| `POST` | `/api/provider/applications/:id/award` | Confirm award for approved application (checks budget) |
| `PATCH` | `/api/provider/awards/:id` | Update disbursement status (`pending\|processing\|paid\|failed`) |
| `GET` | `/api/provider/awards` | List awards and disbursement tracking |
| `GET` | `/api/provider/applications/export.csv`| Secure CSV export (max 5/hour per provider, audited) |

### C. Verifier Portal (`/api/verification/*`, `/api/verifier/*`)
Requires `requireAuth` + `requireRole('verifier', 'admin', 'superadmin')`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/verification/queue` | Verification queue with claiming status, SLA due dates, and priority filters |
| `POST` | `/api/verification/documents/:id/claim` | Claim document for 30 minutes (returns 409 if claimed by another) |
| `POST` | `/api/verification/documents/:id/release` | Release active claim |
| `POST` | `/api/verification/documents/:id/reassign`| Admin reassigns claim to another verifier |
| `GET` | `/api/verification/documents/:id` | Review detail (OCR, profile comparison, history, waiting applications) |
| `POST` | `/api/verification/documents/:id/review` | Structured decision (`approve\|reject\|reupload`), reason codes, corrections |
| `POST` | `/api/verification/documents/:id/flag` | Flag document for suspected fraud/tampering (escalates to admin) |
| `GET` | `/api/verification/stats` | Reviewer stats (claimed, reviewed today, approval rate, queue health) |
| `GET` | `/api/documents/:id/file` | Secure document view (limited to claimed verifiers, owners, and admins) |

### D. Superadmin Portal (`/api/admin/*`, `/api/v1/admin/*`)
Requires `requireAuth` + `requireRole('admin', 'superadmin')`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/users` | List users with role, status, and date range filters |
| `GET` | `/api/admin/users/:id` | User profile summary, application/scholarship counts, last login |
| `POST` | `/api/admin/users` | Create staff account (step-up required; admin creation requires `confirmEmail`) |
| `PATCH` | `/api/admin/users/:id` | Update role/status (cannot change self; last admin protected; step-up) |
| `POST` | `/api/admin/users/:id/force-logout` | Revoke all active sessions by incrementing `tokenVersion` |
| `POST` | `/api/admin/users/:id/reset-password` | Generate and email 1-hour single-use password reset link |
| `GET` | `/api/admin/providers` | List providers with organization verification state and scholarship counts |
| `POST` | `/api/admin/providers/:id/verify` | Verify or unverify provider organization |
| `POST` | `/api/admin/providers/:id/suspend` | Suspend provider account |
| `GET` | `/api/admin/scholarships/pending` | List pending scholarships with unverified organization warnings |
| `GET` | `/api/admin/scholarships/:id/versions` | List rule versions |
| `GET` | `/api/admin/scholarships/:id/diff` | Human-readable diff between rule versions |
| `GET` | `/api/admin/scholarships/:id/impact` | Dry-run eligibility simulation returning aggregate counts only |
| `POST` | `/api/admin/scholarships/:id/review` | Approve or reject pending scholarship / rule version |
| `POST` | `/api/admin/scholarships/:id/rollback` | Step-up rollback creating a new version copying previous rules |
| `POST` | `/api/admin/scholarships/:id/unpublish`| Revert published scholarship to draft |
| `GET` | `/api/admin/audit` | Filterable audit logs with pagination |
| `GET` | `/api/admin/audit/eligibility` | Submission-time eligibility snapshots (student IDs only) |
| `GET` | `/api/admin/audit/export.csv` | Export complete cryptographic audit trail as CSV (step-up required) |
| `GET` | `/api/admin/audit/verify` | Re-computes SHA-256 hash chain and verifies ledger integrity |
| `GET` | `/api/admin/analytics` | Signup trends, application conversion funnel, and AI extraction accuracy |
| `GET` | `/api/admin/security-events` | Filtered security audit trail (lockouts, step-up failures, wrong portals) |
| `GET` | `/api/admin/settings` | Read platform configuration |
| `PUT` | `/api/admin/settings` | Update settings allowlist (`timezone`, `supportEmail`, `verifierSlaHours`, etc.) |
| `GET` | `/api/admin/system` | System health, uptime, email status, scheduled job status (no secrets) |
| `POST` | `/api/admin/step-up` | Re-authenticate password to receive 5-minute elevated session claim |

---

## 2. Permission Matrix (`backend/src/config/permissions.js`)

| Permission | Student | Provider | Verifier | Admin | Superadmin |
|---|:---:|:---:|:---:|:---:|:---:|
| `dashboard:read` | ✅ | ❌ | ❌ | ✅ | ✅ (`*`) |
| `scholarship:read` | ✅ | ✅ | ❌ | ✅ | ✅ (`*`) |
| `scholarship:create` / `edit` | ❌ | ✅ | ❌ | ✅ | ✅ (`*`) |
| `scholarship:approve` / `rollback`| ❌ | ❌ | ❌ | ✅ | ✅ (`*`) |
| `application:read_own` | ✅ | ✅ | ❌ | ✅ | ✅ (`*`) |
| `application:read_all` | ❌ | ❌ | ❌ | ✅ | ✅ (`*`) |
| `award:create` / `manage` | ❌ | ✅ | ❌ | ✅ | ✅ (`*`) |
| `document:claim` / `release` | ❌ | ❌ | ✅ | ✅ | ✅ (`*`) |
| `document:review` / `flag` | ❌ | ❌ | ✅ | ✅ | ✅ (`*`) |
| `document:file_read` | ✅ (Own) | ❌ | ✅ (Claimed) | ✅ | ✅ (`*`) |
| `user:manage` / `step_up` | ❌ | ❌ | ❌ | ✅ | ✅ (`*`) |
| `settings:manage` | ❌ | ❌ | ❌ | ✅ | ✅ (`*`) |
| `audit:verify` | ❌ | ❌ | ❌ | ✅ | ✅ (`*`) |

---

## 3. Data-Visibility Matrix (Least Privilege)

| Field | Student | Provider (Unapproved) | Provider (Approved/Awarded) | Verifier | Admin / Superadmin |
|---|:---:|:---:|:---:|:---:|:---:|
| **Name** | Self | ✅ | ✅ | ✅ | ✅ |
| **Email** | Self | ❌ *Redacted* | ✅ | ❌ *Redacted* | ✅ |
| **Mobile / Phone** | Self | ❌ *Redacted* | ✅ | ❌ *Redacted* | ✅ |
| **Address** | Self | ❌ *Redacted* | ✅ | ❌ *Redacted* | ✅ |
| **Academic Marks** | Self | ✅ | ✅ | ❌ | ✅ |
| **Family Income** | Self | ✅ (If rule uses it) | ✅ (If rule uses it) | ❌ | ✅ |
| **Doc Verification Status** | Self | ✅ | ✅ | ✅ | ✅ |
| **Raw Document Files** | Self | ❌ *Blocked* | ❌ *Blocked* | ✅ (Claimed only) | ✅ |
| **Internal Notes** | ❌ *Hidden* | ✅ (Own apps) | ✅ (Own apps) | ❌ | ✅ |

---

## 4. Tamper-Evident Audit Verification Procedure

The audit ledger enforces cryptographic integrity using sequential SHA-256 hash chaining:
$$\text{hash}_n = \text{SHA-256}(\text{sequence}_n + \text{hash}_{n-1} + \text{actorId} + \text{action} + \text{targetType} + \text{targetId} + \text{details} + \text{ip} + \text{timestamp})$$

- In addition, write-once schema hooks reject any `updateOne`, `updateMany`, `deleteOne`, or `deleteMany` commands on the `AuditLog` collection.
- To verify the ledger integrity, call:
  ```bash
  GET /api/admin/audit/verify
  ```
- If an attacker tampers with a historical row, the endpoint returns:
  ```json
  {
    "ok": false,
    "verified": false,
    "brokenRowId": "655f...",
    "sequence": 142,
    "error": "Tampering detected at sequence 142: hash mismatch. Record has been altered."
  }
  ```

---

## 5. Database Migrations

Migrations are versioned, idempotent, and tracked in the `SchemaMigration` collection:

```bash
# Run all pending migrations
node backend/migrations/runner.js
```

Applied migrations:
- `001_add_amount_period.js`: Backfills amount and period defaults.
- `002_foundation.js`: Initializes default user `tokenVersion`, application `version`, system settings, and builds initial audit hash chain.
- `003_verifier_setup.js`: Backfills 48h SLA `dueAt` for pending documents and configures verification queue indexes.
- `004_provider_setup.js`: Backfills scholarship statuses and synchronizes indexes for `ProviderProfile`, `ApplicationEvaluation`, `ApplicationNote`, `Award`.
- `005_superadmin_setup.js`: Ensures default system settings and indexes for Superadmin portal.

---

## 6. Seed Data & Test Execution

### Populating Seed Data (Dev Environment Only)
```bash
node backend/seed.js
```

Default credentials (Password: `ChangeMe123!`):
- **Superadmin**: `superadmin@example.com` or `admin@example.com`
- **Provider (Verified)**: `provider@example.com` (Tata Trust)
- **Provider (Unverified)**: `provider2@example.com` (Apex Guild)
- **Verifier**: `verifier@example.com` / `verifier2@example.com`
- **Student**: `student@example.com` (Ramya Krishnan) / `student2..30@example.com`

### Running Test Suites
```bash
# Stage 1: Foundation (30 tests)
node backend/test-stage1-foundation.js

# Stage 2: Verifier Backend (27 tests)
node backend/test-stage2-verifier.js

# Stage 3: Provider Backend (27 tests)
node backend/test-stage3-provider.js

# Stage 4: Superadmin Backend (23 tests)
node backend/test-stage4-superadmin.js

# Regression Tests: Student & Core API (121 tests)
node backend/test-step1-additive.js
node backend/test-step2-dashboard.js
node backend/test-step3-counters-scholarships.js
node backend/test-step4-api-client.js

# Mail, Templates, OTP & Verification Token Suite
npm test --prefix backend
```
Total: **228 automated tests passing across 8 test suites.**

---

## 7. Mail and OTP (`backend/src/utils/mail.js`)

All email transport, HTML/plain-text rendering, OTP lifecycle management, verification JWT tokens, and expired record cleanup live in **one single file**: `backend/src/utils/mail.js`. No other backend file imports `nodemailer` or implements OTP code generation/hashing.

### Capabilities
- **Mail Transport (`getMailConfig`, `verifyMailConnection`, `setTestTransport`, `createMemoryTransport`)**: Cached Nodemailer transport with connect/greeting/socket timeouts, retry on transient SMTP errors (up to 2 retries), production readiness checks, and an injectable memory transport for automated tests.
- **Email Dispatch (`sendEmail`, `sendTemplatedEmail`, named `send*` helpers)**: Never throws into Express request handlers (returns `{ ok, messageId?, mode?, error?, code? }`), escapes all user-supplied HTML, omits tracking pixels/secrets, and attaches unsubscribe/preference notices to non-essential emails (essential security emails cannot be disabled via notification preferences).
- **OTP Core & Purposes (`OTP_PURPOSES`, `OTP_PURPOSE_SETTINGS`, `sendOtp`, `verifyOtp`, `invalidateOtps`)**: Generates 6-digit zero-padded codes via `crypto.randomInt`, stores only HMAC-SHA256 hashes in `OtpCode` (10-minute TTL), verifies via `crypto.timingSafeEqual`, enforces a 60-second resend cooldown (`retryAfterSeconds`), limits sends to 5/hour per email (in addition to IP rate limiters), invalidates codes after 5 wrong attempts, and invalidates earlier unused codes when a new code is requested.
- **Verification Tokens (`signVerificationToken`, `checkVerificationToken`)**: Issues and checks 15-minute JWTs bound to `email`, `purpose`, and optional `role`.
- **Cleanup (`cleanupExpiredOtps`, `cleanupExpiredMailRecords`)**: Purges expired and consumed OTPs / password reset tokens (invoked by `cron/jobs.js`).

### Email Templates (`emailTemplates`)

| Template Name | Essential | Purpose |
| :--- | :---: | :--- |
| `otpCode` | Yes | Purpose-specific 6-digit OTP verification code |
| `passwordResetLink` | Yes | 1-hour password reset link |
| `googleSignInNotice` | Yes | Notice for Google-only accounts requesting reset |
| `passwordChanged` | Yes | Password updated security confirmation |
| `welcome` | No | Post-registration onboarding welcome email |
| `accessRequestReceived` | Yes | Confirmation sent to institutional requester |
| `newAccessRequestSupport` | Yes | Alert sent to `SUPPORT_EMAIL` with `/admin` link |
| `accessRequestApproved` | Yes | Portal approval notice with sign-in link |
| `accessRequestRejected` | Yes | Portal rejection update with optional reviewer note |
| `invitation` | Yes | Staff invitation link (`provider` / `verifier`) |
| `applicationStatusUpdate` | No | Submitted / under review / approved / rejected / withdrawn |
| `documentReviewed` | No | Approved, rejected, re-upload requested, and corrected values |
| `deadlineReminder` | No | 7, 3, and 1-day deadline reminders & closed scholarship alerts |
| `newMatchingScholarship` | No | Newly eligible scholarship match notification |
| `awardStatus` | No | Award `processing` / `paid` / `failed` (never includes bank account numbers) |
| `contactReceived` | Yes | Contact form confirmation to sender |
| `contactSupportNotification` | Yes | Contact inquiry alert to `SUPPORT_EMAIL` |
| `newsletterConfirmed` | No | Newsletter subscription confirmation with preference link |
| `accountDeletionRequested` | Yes | Account deletion confirmation with cancel link |
| `dataExportReady` | Yes | Personal data export download notice |
| `notificationGeneric` | Configurable | Shared template used by `services/notify.js` |

### OTP Purposes & Settings (`OTP_PURPOSE_SETTINGS`)

| Purpose (`OTP_PURPOSES`) | Expiry | Max Attempts | Cooldown | Hourly Limit | Existing Account Blocks (`409`) | Verification Token Returned |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `REGISTRATION` (`register`) | 10 min | 5 | 60s | 5 / hr | Yes | Yes (`email_verified`) |
| `ACCESS_REQUEST` (`access_request`) | 10 min | 5 | 60s | 5 / hr | No (requires `provider`/`verifier` role) | Yes (`access_request_email`) |
| `EMAIL_VERIFY` (`email_verify`) | 10 min | 5 | 60s | 5 / hr | No | No |
| `EMAIL_CHANGE` (`email_change`) | 10 min | 5 | 60s | 5 / hr | Yes | No |
| `PASSWORD_RESET` (`password_reset`) | 10 min | 5 | 60s | 5 / hr | No | Yes (`password_reset_verified`) |

### Environment Variables (`backend/.env`)

| Variable | Description |
| :--- | :--- |
| `SMTP_HOST` | SMTP server hostname (e.g. `smtp.gmail.com`) |
| `SMTP_PORT` | SMTP port (`465` for TLS/SSL or `587` for STARTTLS) |
| `SMTP_USER` | SMTP login username / sender account |
| `SMTP_PASS` | SMTP password or Gmail App Password |
| `MAIL_FROM` | From header shown to recipients (e.g. `"Scholarship Navigator AI" <no-reply@...>`) |
| `SUPPORT_EMAIL` | Support inbox receiving access requests & contact inquiries |
| `FRONTEND_URL` | Frontend origin used in password reset, approval, and admin email links |

### Development Mode Fallback
When SMTP credentials are omitted (or placeholders) and `NODE_ENV !== "production"`, `sendEmail()` does **not** fail — it prints the email summary, OTP code, or action link to the backend server console so local testing works immediately without SMTP setup. When `NODE_ENV === "production"`, missing SMTP returns `{ ok: false, code: "smtp_not_configured" }` and never prints OTP codes or tokens to logs.

### Adding a New Email Template (3 Steps)
1. Add a renderer method in `emailTemplates` inside `backend/src/utils/mail.js` using `renderEmailLayout()` and `escapeHtml()` on every user-provided field, returning `{ subject, html, text }`.
2. Export a thin wrapper in Section 5 & Section 10 (for example `sendCustomEmail = (to, data) => sendTemplatedEmail("customEmail", to, data)`).
3. Add a sample fixture case in `backend/tests/mail.test.js` and run `npm test --prefix backend`.

### Adding a New OTP Purpose (3 Steps)
1. Add the key to `OTP_PURPOSES` in Section 6 of `backend/src/utils/mail.js` and define its policy object in `OTP_PURPOSE_SETTINGS` (`expiryMinutes`, `maxAttempts`, `cooldownSeconds`, `blockIfAccountExists`, `issuesVerificationToken`).
2. Add the corresponding copy entry in `OTP_COPY_BY_PURPOSE` inside Section 4 (`emailTemplates.otpCode`).
3. Export a `send*Otp` / `verify*Otp` pair in Section 7 & Section 10, then add unit/endpoint assertions in `backend/tests/mail.test.js`.
