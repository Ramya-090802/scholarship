/**
 * Central Frontend Environment Configuration
 *
 * Reads and validates all VITE_* environment variables from frontend/.env.
 * No other frontend module should access `import.meta.env` or `process.env` directly.
 */

const rawEnv = import.meta.env || {};
const isDev = Boolean(rawEnv.DEV);

function normalizeNoTrailingSlash(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function parseBooleanFlag(value, defaultValue = true) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function validateUrlVar(name, rawValue, { required = true } = {}) {
  const trimmed = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();

  if (!trimmed) {
    if (required) {
      return {
        value: '',
        error: `Missing ${name} in frontend/.env. See frontend/README.md and restart the dev server.`,
      };
    }
    return { value: '', error: null };
  }

  if (trimmed.endsWith('/')) {
    return {
      value: normalizeNoTrailingSlash(trimmed),
      error: `Invalid ${name} ("${trimmed}"): must not end with a trailing slash.`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        value: '',
        error: `Invalid ${name} ("${trimmed}"): protocol must be http:// or https://.`,
      };
    }
    return { value: trimmed, error: null };
  } catch {
    return {
      value: '',
      error: `Invalid ${name} ("${trimmed}"): must be a valid full URL without a trailing slash (see frontend/README.md).`,
    };
  }
}

const apiBaseResult = validateUrlVar('VITE_API_BASE_URL', rawEnv.VITE_API_BASE_URL, {
  required: true,
});
const backendUrlResult = validateUrlVar('VITE_BACKEND_URL', rawEnv.VITE_BACKEND_URL, {
  required: true,
});
const appUrlResult = validateUrlVar('VITE_APP_URL', rawEnv.VITE_APP_URL, {
  required: true,
});

export const envErrors = [
  apiBaseResult.error,
  backendUrlResult.error,
  appUrlResult.error,
].filter(Boolean);

if (envErrors.length > 0 && isDev) {
  console.error(
    `[env] Frontend environment configuration error(s):\n${envErrors.map((e) => ` - ${e}`).join('\n')}`
  );
}

export const apiBaseUrl = apiBaseResult.value;
export const backendUrl = backendUrlResult.value;
export const appUrl = appUrlResult.value;
export const appName = String(rawEnv.VITE_APP_NAME || '').trim() || 'Scholarship Navigator AI';
export const enableGoogleSignin = parseBooleanFlag(rawEnv.VITE_ENABLE_GOOGLE_SIGNIN, true);
export const supportEmail =
  String(rawEnv.VITE_SUPPORT_EMAIL || '').trim() || 'support@scholarshipnavigator.ai';

export const features = Object.freeze({
  googleSignin: enableGoogleSignin,
});

/**
 * Derived endpoint URLs built from apiBaseUrl so there is one source of truth.
 */
export const urls = Object.freeze({
  googleAuthUrl: (callbackUrl = '') => {
    const base = `${apiBaseUrl}/auth/google`;
    return callbackUrl ? `${base}?callbackUrl=${encodeURIComponent(callbackUrl)}` : base;
  },
  adminAuditExportUrl: () => `${apiBaseUrl}/admin/audit/export`,
  providerExportUrl: (qs = '') =>
    `${apiBaseUrl}/provider/applications/export${qs ? `?${qs}` : ''}`,
  studentDocUploadUrl: () => `${apiBaseUrl}/student/documents/upload`,
  legacyDocUploadUrl: () => `${apiBaseUrl}/documents`,
  studentDocFileUrl: (id) => `${apiBaseUrl}/student/documents/${id}/file`,
  verificationDocFileUrl: (id) => `${apiBaseUrl}/verification/documents/${id}/file`,
  supportMailto: `mailto:${supportEmail}`,
});

export const env = Object.freeze({
  apiBaseUrl,
  backendUrl,
  appUrl,
  appName,
  enableGoogleSignin,
  features,
  supportEmail,
  urls,
  isDev,
  isValid: envErrors.length === 0,
  errors: Object.freeze([...envErrors]),
});

export default env;
