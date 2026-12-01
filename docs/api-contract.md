# Scholarship Navigator AI - API Contract

## Authentication & Access Requests Specification

### 1. OTP Generation (`POST /api/auth/otp/send`)
- **Rate Limit**: 10 requests per hour per IP. 60-second cooldown per (email, purpose).
- **Request Body**:
  ```json
  {
    "email": "officer@college.edu",
    "purpose": "access_request",
    "role": "verifier" // "verifier" | "provider"
  }
  ```
- **Responses**:
  - `200 OK`:
    ```json
    {
      "ok": true,
      "message": "We sent a 6-digit code to officer@college.edu. It expires in 10 minutes.",
      "expiresInSeconds": 600,
      "resendAfterSeconds": 60
    }
    ```
  - `400 Bad Request`: Invalid email format or role.
  - `429 Too Many Requests`: Cooldown active or rate limit exceeded.

### 2. OTP Verification (`POST /api/auth/otp/verify`)
- **Request Body**:
  ```json
  {
    "email": "officer@college.edu",
    "code": "123456",
    "purpose": "access_request",
    "role": "verifier"
  }
  ```
- **Responses**:
  - `200 OK`:
    ```json
    {
      "ok": true,
      "message": "Email verified successfully!",
      "verificationToken": "<jwt_token_signed_15m_expiry>"
    }
    ```
  - `400 Bad Request`: Invalid or expired code, max attempts reached (5 attempts limit).

### 3. Access Request Submission (`POST /api/public/access-requests`)
- **Rate Limit**: 5 requests per hour per IP, 3 requests per 24 hours per email.
- **Request Body**:
  ```json
  {
    "requestedRole": "verifier", // or "provider"
    "verificationToken": "<jwt_token_from_otp_verify>",
    "password": "Password123", // 8-100 chars, >= 1 letter, >= 1 number, != email
    "fullName": "Dr. Rajesh Sharma",
    "email": "officer@college.edu",
    "organizationName": "National Institute of Technology",
    "position": "Dean of Academic Affairs", // optional
    "message": "Verification authority for 2500 enrolled students.", // 10-1000 chars
    "consent": true,
    "website": "" // hidden honeypot field, must be empty
  }
  ```
- **Responses**:
  - `200 OK` (Uniform response for new submissions, existing account, or deduplicated pending request):
    ```json
    {
      "ok": true,
      "message": "Thanks. Our team will review your request and email you within 2 working days."
    }
    ```
  - `400 Bad Request`: Token expired/invalid, role mismatch, password rule violation, or missing required fields.
  - `429 Too Many Requests`: Rate limit exceeded.

### 4. Portal Sign-in (`POST /api/auth/login`)
- **Request Body**:
  ```json
  {
    "email": "officer@college.edu",
    "password": "Password123",
    "portal": "verifier"
  }
  ```
- **Responses**:
  - `200 OK`: User signed in successfully, returns JWT session token and user object.
  - `403 Forbidden` (`code: "access_pending"`):
    Returned when no user account exists, but a pending AccessRequest exists for this email and the password matches:
    ```json
    {
      "code": "access_pending",
      "error": "Your request is waiting for approval. We will email you.",
      "message": "Your request is waiting for approval. We will email you."
    }
    ```
  - `401 Unauthorized`: Returned when email or password does not match (generic error prevents enumeration).

### 5. Admin Review of Access Request (`POST /api/admin/access-requests/:id/review`)
- **Authentication**: Requires Superadmin token.
- **Request Body**:
  ```json
  {
    "decision": "approved", // "approved" | "rejected"
    "note": "Credentials verified via state higher education portal."
  }
  ```
- **Responses**:
  - `200 OK`:
    On approval: creates the user account with the requested role and verified email, clears `passwordHash` from the access request record, and dispatches an approval email with sign-in link.
    On rejection: clears `passwordHash` from the access request record, sets status to `rejected`, and dispatches notification.
