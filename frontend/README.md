# Scholarship Navigator AI — Frontend

React + Vite single-page application for Scholarship Navigator AI (Student, Provider, Verifier, and SuperAdmin portals), running at `http://localhost:3000` in development.

## Frontend environment

This frontend uses **one single environment file**: `frontend/.env` (there is no `.env.example`, `.env.local`, `.env.development`, or `.env.production`). Having a single file keeps all public URLs and flags in one place and avoids multi-file precedence confusion. Endpoint URLs such as Google OAuth sign-in (`/auth/google`), document upload/preview URLs, and CSV/audit export links are derived in code from `VITE_API_BASE_URL` via `src/config/env.js`.

> **Security Warning:** Never put secrets (`JWT_SECRET`, `MONGODB_URI`, `SMTP_*` credentials, `GOOGLE_CLIENT_SECRET`, `BANK_DATA_KEY`, `ANTHROPIC_API_KEY`, database passwords, or private keys) in `frontend/.env`. Vite embeds every `VITE_*` variable into public browser JavaScript. Run `npm run check:env` (also triggered automatically before `dev` and `build`) to verify zero forbidden secret names exist.

### Creating `frontend/.env` (New Setup)

Because `frontend/.env` is ignored by Git (Option B), create `frontend/.env` manually on a fresh clone using these local development defaults:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_BACKEND_URL=http://localhost:5000
VITE_APP_URL=http://localhost:3000
VITE_APP_NAME=Scholarship Navigator AI
VITE_ENABLE_GOOGLE_SIGNIN=true
VITE_SUPPORT_EMAIL=support@scholarshipnavigator.ai
```

*(If your local backend runs on port `4000` instead of `5000`, set `VITE_API_BASE_URL=http://localhost:4000/api/v1` and `VITE_BACKEND_URL=http://localhost:4000`.)*

### Environment Variables Reference

| Variable | Required | Example | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | **Required** | `http://localhost:5000/api/v1` | Base URL for all backend API requests (`http://` or `https://`, **no trailing slash**). Also used to derive Google OAuth (`/auth/google`), document upload/file preview, and CSV export links. |
| `VITE_BACKEND_URL` | **Required** | `http://localhost:5000` | Public origin URL of the Express backend server (no trailing slash). |
| `VITE_APP_URL` | **Required** | `http://localhost:3000` | Public origin URL where this frontend app runs (no trailing slash). |
| `VITE_APP_NAME` | Optional | `Scholarship Navigator AI` | Application display name (defaults to `Scholarship Navigator AI`). |
| `VITE_ENABLE_GOOGLE_SIGNIN` | Optional | `true` | Feature flag (`"true"` or `"false"`) controlling whether the "Continue with Google" button renders on the Student auth page. |
| `VITE_SUPPORT_EMAIL` | Optional | `support@scholarshipnavigator.ai` | Public support contact email shown in the landing page footer (`mailto:` link). |

### Production Deployment & Rebuild Reminder

Production values are **not** stored in a committed file. Configure the exact same `VITE_*` variables in your hosting provider's environment / build settings (Vercel, Netlify, Cloudflare Pages, Render, Docker build args, etc.) using your HTTPS domains:

- `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`
- `VITE_BACKEND_URL=https://api.yourdomain.com`
- `VITE_APP_URL=https://app.yourdomain.com`
- `VITE_APP_NAME=Scholarship Navigator AI`
- `VITE_ENABLE_GOOGLE_SIGNIN=true`
- `VITE_SUPPORT_EMAIL=support@yourdomain.com`

> **Rebuild / Restart Reminder:** Vite evaluates `VITE_*` variables at **startup (`npm run dev`) and build time (`npm run build`)**.
> - Locally: always **restart `npm run dev`** after editing `frontend/.env`.
> - Production: always **trigger a new build / redeploy** after changing any environment variable in your host settings.

### Troubleshooting

- **Variable is `undefined`**:
  1. Ensure the variable name starts with `VITE_` (not `NEXT_PUBLIC_` or `REACT_APP_`).
  2. Confirm the file is `frontend/.env` (next to `package.json`, not inside `src/`).
  3. Restart `npm run dev` (or rerun `npm run build`) after editing `frontend/.env`.
- **Requests go to the wrong URL**:
  1. Check `VITE_API_BASE_URL` in `frontend/.env` and make sure it has **no trailing slash**.
  2. Confirm no stray `.env.local`, `.env.development`, or `.env.production` files exist in `frontend/`.
  3. Restart `npm run dev` / redeploy.
- **CORS error**:
  1. Verify `CLIENT_ORIGIN` and `FRONTEND_URL` in `backend/.env` match `VITE_APP_URL` exactly (e.g., `http://localhost:3000` in dev or `https://app.yourdomain.com` in prod, with no trailing slash), and restart the backend server.
- **Cookies not sent**:
  1. Confirm requests keep `credentials: 'include'` (built into `src/api.js`) and backend CORS sets `credentials: true`.
  2. In production HTTPS, set `NODE_ENV=production` on the backend so cookies include `Secure`, and ensure consistent domain / `SameSite` settings (`SameSite=Lax` for same-site subdomains, or `SameSite=None; Secure` for cross-site domains).

## Available Scripts

- `npm run check:env` — Verifies zero forbidden secret/backend variable names exist in `frontend/.env*`.
- `npm run dev` — Runs `check:env` then starts Vite dev server on port `3000`.
- `npm run build` — Runs `check:env` then builds production assets into `dist/`.
- `npm run lint` — Runs `oxlint`.
