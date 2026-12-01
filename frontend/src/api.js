import { apiBaseUrl, env } from './config/env.js';

let currentBaseUrl = apiBaseUrl;
let apiConfig = {
  getToken: () => (typeof localStorage !== 'undefined' ? localStorage.getItem('token') || '' : ''),
  onUnauthorized: null,
};

export const BASE_URL = apiBaseUrl;

/**
 * Returns the active API base URL (from env config or configureApi override).
 */
export function getBaseUrl() {
  return currentBaseUrl;
}

/**
 * Configures runtime API client options (baseUrl, token getter, unauthorized callback).
 */
export function configureApi(options = {}) {
  if (options.baseUrl !== undefined) {
    const cleaned = String(options.baseUrl || '').trim().replace(/\/+$/, '');
    if (cleaned) {
      currentBaseUrl = cleaned;
    }
  }
  if (typeof options.getToken === 'function') {
    apiConfig.getToken = options.getToken;
  }
  if (typeof options.onUnauthorized === 'function') {
    apiConfig.onUnauthorized = options.onUnauthorized;
  }
  return { baseUrl: currentBaseUrl };
}

export const ROLE_HOME = {
  student: '/dashboard',
  provider: '/provider',
  verifier: '/verifier',
  admin: '/admin',
  superadmin: '/admin',
};

/**
 * Custom API Error class exposing status, code, suggestedPortal, and issues.
 */
export class ApiError extends Error {
  constructor(message, status = 500, data = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.code = data?.code || null;
    this.suggestedPortal = data?.suggestedPortal || null;
    this.retryAfterSeconds = data?.retryAfterSeconds || null;
    this.issues = data?.issues || [];
  }
}

/**
 * Shared API client for Scholarship Navigator AI
 * Handles authentication header injection, credentials, error extraction,
 * and JSON parsing.
 */
export async function api(path, options = {}) {
  const token = apiConfig.getToken();
  const activeBase = getBaseUrl();

  if (!path.startsWith('http') && !activeBase) {
    throw new ApiError(
      env.errors[0] || 'Missing VITE_API_BASE_URL in frontend/.env.',
      500,
      { code: 'invalid_env', issues: env.errors }
    );
  }

  const url = path.startsWith('http')
    ? path
    : `${activeBase}${path.startsWith('/') ? path : `/${path}`}`;

  // Default headers
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    ...(options.headers || {}),
  };

  // If Content-Type was explicitly set to undefined or null (e.g. for uploads), remove it
  if (options.headers && options.headers['Content-Type'] === undefined) {
    delete headers['Content-Type'];
  }

  let response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new ApiError(
      `Cannot reach the API server at ${activeBase}. Check VITE_API_BASE_URL in frontend/.env and ensure the backend is running.`,
      0,
      { code: 'network_error', cause: networkErr?.message }
    );
  }

  let data;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = {};
    }
  } else {
    const text = await response.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    const message = (data && (data.message || data.error)) || 'Request failed';
    const error = new ApiError(message, response.status, data);

    // Session expiration handling (only redirect on authenticated routes, not public pages or status checks)
    const isPublicPage = typeof window !== 'undefined' && (
      window.location.pathname === '/' ||
      window.location.pathname === '/get-started' ||
      window.location.pathname.startsWith('/auth')
    );
    if (
      response.status === 401 &&
      !path.includes('/auth/login') &&
      !path.includes('/auth/register') &&
      !path.includes('/auth/me')
    ) {
      if (typeof apiConfig.onUnauthorized === 'function') {
        apiConfig.onUnauthorized(error);
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (typeof window !== 'undefined' && !isPublicPage) {
          window.location.href = '/auth?error=session_expired';
        }
      }
    }

    throw error;
  }

  return data;
}

// Convenience methods
api.get = function (path, options = {}) {
  return api(path, { method: 'GET', ...options });
};

api.post = function (path, body, options = {}) {
  return api(path, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...options,
  });
};

api.patch = function (path, body, options = {}) {
  return api(path, {
    method: 'PATCH',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...options,
  });
};

api.put = function (path, body, options = {}) {
  return api(path, {
    method: 'PUT',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...options,
  });
};

api.delete = function (path, options = {}) {
  return api(path, { method: 'DELETE', ...options });
};

api.upload = function (path, formData, options = {}) {
  const token = localStorage.getItem('token') || '';
  const customHeaders = { ...(options.headers || {}) };
  delete customHeaders['Content-Type'];

  return api(path, {
    method: 'POST',
    body: formData,
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...customHeaders,
      'Content-Type': undefined,
    },
  });
};

/**
 * Logout helper that clears localStorage and redirects to /auth
 */
export function logout(redirectUrl = '/auth') {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.clear();
  window.location.href = redirectUrl;
}

api.logout = logout;

// ─── Modular Namespace Endpoints ─────────────────────────────────────────────
api.auth = {
  login: (emailOrCreds, password, portal) => {
    if (typeof emailOrCreds === 'object' && emailOrCreds !== null) {
      return api.post('/auth/login', emailOrCreds);
    }
    const payload = { email: emailOrCreds, password };
    if (portal) payload.portal = portal;
    return api.post('/auth/login', payload);
  },
  register: (userData) => api.post('/auth/register', userData),
  sendOtp: (email) => api.post('/auth/otp/send', { email }),
  verifyOtp: (email, code) => api.post('/auth/otp/verify', { email, code }),
  sendVerificationEmail: () => api.post('/auth/verify-email/send'),
  confirmVerificationEmail: (code) => api.post('/auth/verify-email/confirm', { code }),
  forgotPassword: (email, portal) => api.post('/auth/forgot-password', { email, portal }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),
  verifyInvite: (token) => api.get(`/auth/verify-invite?token=${encodeURIComponent(token)}`),
  acceptInvite: (tokenOrData, name, password) => {
    if (typeof tokenOrData === 'object' && tokenOrData !== null) {
      return api.post('/auth/accept-invite', tokenOrData);
    }
    return api.post('/auth/accept-invite', { token: tokenOrData, name, password });
  },
  me: () => api.get('/auth/me'),
  logout: () => logout(),
  googleUrl: (callbackUrl = '') => {
    const base = `${getBaseUrl()}/auth/google`;
    return callbackUrl ? `${base}?callbackUrl=${encodeURIComponent(callbackUrl)}` : base;
  },
};

api.profile = {
  get: () => api.get('/profile'),
  update: (profileData) => api.put('/profile', profileData),
  consent: (data = { consent: true }) => api.post('/profile/consent', data),
  export: () => api.get('/profile/export'),
  delete: () => api.delete('/profile'),
};

api.documents = {
  list: () => api.get('/documents'),
  upload: (formData) => api.upload('/documents', formData),
  uploadWithProgress: (file, type = 'certificate', onProgress) => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const token = localStorage.getItem('token') || '';
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', type);

      xhr.open('POST', `${getBaseUrl()}/documents`);
      xhr.withCredentials = true;
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const percentComplete = Math.round((e.loaded / e.total) * 100);
            onProgress(percentComplete);
          }
        };
      }

      xhr.onload = () => {
        let res;
        try {
          res = JSON.parse(xhr.responseText);
        } catch {
          res = { message: xhr.responseText };
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(res);
        } else {
          const err = new Error(res.message || res.error || 'Upload failed');
          err.status = xhr.status;
          err.data = res;
          reject(err);
        }
      };

      xhr.onerror = () => reject(new Error('Network error during file upload'));
      xhr.send(formData);
    });
  },
  confirm: (id, values) => api.post(`/documents/${id}/confirm`, values),
};

api.scholarships = {
  recommendations: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/scholarships/recommendations${qs ? `?${qs}` : ''}`);
  },
  get: (id) => api.get(`/scholarships/${id}`),
  eligibility: (id) => api.get(`/scholarships/${id}/eligibility`),
  checklist: (id) => api.get(`/scholarships/${id}/checklist`),
  ask: (id, question) => api.post(`/scholarships/${id}/ask`, { question }),
};

api.applications = {
  my: () => api.get('/applications/my'),
  create: (data) => api.post('/applications', data),
  withdraw: (id) => api.post(`/applications/${id}/withdraw`),
};

api.notifications = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`, {}),
  markAllRead: () => api.patch('/notifications/read-all', {}),
};

api.public = {
  portals: () => api.get('/public/portals'),
  dashboards: () => api.get('/public/dashboards'),
  sendAccessOtp: (email, role) =>
    api.post('/auth/otp/send', { email, purpose: 'access_request', role }),
  verifyAccessOtp: (email, code, role) =>
    api.post('/auth/otp/verify', { email, code, purpose: 'access_request', role }),
  requestAccess: (data) => api.post('/public/access-requests', data),
};

api.admin = {
  users: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  userDetail: (id) => api.get(`/admin/users/${id}`),
  createUser: (data) => api.post('/admin/users', data),
  updateRole: (userId, role) => api.patch(`/admin/users/${userId}`, { role }),
  updateUser: (userId, data) => api.patch(`/admin/users/${userId}`, data),
  forceLogout: (userId) => api.post(`/admin/users/${userId}/force-logout`),
  resetPassword: (userId) => api.post(`/admin/users/${userId}/reset-password`),
  providers: () => api.get('/admin/providers'),
  verifyProvider: (id, value, note) => api.post(`/admin/providers/${id}/verify`, { value, note }),
  suspendProvider: (id) => api.post(`/admin/providers/${id}/suspend`),
  scholarships: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/scholarships${qs ? `?${qs}` : ''}`);
  },
  importScholarships: (data) => api.post('/admin/scholarships/import', data),
  pendingScholarships: () => api.get('/admin/scholarships/pending'),
  scholarshipVersions: (id) => api.get(`/admin/scholarships/${id}/versions`),
  scholarshipDiff: (id, from, to) => {
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/scholarships/${id}/diff${qs ? `?${qs}` : ''}`);
  },
  scholarshipImpact: (id, version) =>
    api.get(`/admin/scholarships/${id}/impact${version ? `?version=${version}` : ''}`),
  reviewScholarship: (id, decision, note) =>
    api.post(`/admin/scholarships/${id}/review`, { decision, note }),
  rollbackScholarship: (id, toVersion, note) =>
    api.post(`/admin/scholarships/${id}/rollback`, { toVersion, note }),
  unpublishScholarship: (id) => api.post(`/admin/scholarships/${id}/unpublish`),
  deleteScholarship: (id) => api.delete(`/admin/scholarships/${id}`),
  audit: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/audit${qs ? `?${qs}` : ''}`);
  },
  exportAudit: () => {
    const token = apiConfig.getToken();
    return fetch(`${getBaseUrl()}/admin/audit/export`, {
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  },
  auditVerify: () => api.get('/admin/audit/verify'),
  auditEligibility: (scholarshipId) => {
    const qs = scholarshipId ? `?scholarshipId=${scholarshipId}` : '';
    return api.get(`/admin/audit/eligibility${qs}`);
  },
  stats: () => api.get('/admin/stats'),
  analytics: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/analytics${qs ? `?${qs}` : ''}`);
  },
  securityEvents: () => api.get('/admin/security-events'),
  settings: () => api.get('/admin/settings'),
  updateSettings: (data) => api.put('/admin/settings', data),
  systemHealth: () => api.get('/admin/system'),
  stepUp: (password) => api.post('/admin/step-up', { password }),
  flaggedDocuments: () => api.get('/admin/flagged-documents'),
  clearFlag: (id, note) => api.post(`/admin/flagged-documents/${id}/clear`, { note }),
  verifiersStats: () => api.get('/admin/verifiers/stats'),
  accessRequests: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/admin/access-requests${qs ? `?${qs}` : ''}`);
  },
  reviewAccessRequest: (id, decision, note) =>
    api.post(`/admin/access-requests/${id}/review`, { decision, note }),
};

api.provider = {
  profile: () => api.get('/provider/profile'),
  updateProfile: (data) => api.put('/provider/profile', data),
  dashboard: () => api.get('/provider/dashboard'),
  overview: () => api.get('/provider/overview'),
  scholarships: () => api.get('/provider/scholarships'),
  createScholarship: (data) => api.post('/provider/scholarships', data),
  updateScholarship: (id, data) => api.put(`/provider/scholarships/${id}`, data),
  submitScholarship: (id) => api.post(`/provider/scholarships/${id}/submit`),
  closeScholarship: (id, note) => api.post(`/provider/scholarships/${id}/close`, { note }),
  duplicateScholarship: (id) => api.post(`/provider/scholarships/${id}/duplicate`),
  deleteScholarship: (id) => api.delete(`/provider/scholarships/${id}`),
  rules: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/provider/rules${qs ? `?${qs}` : ''}`);
  },
  validateRules: (rules) => api.post('/provider/rules/validate', { rules }),
  previewRules: (rules, profile) => api.post('/provider/rules/preview', { rules, profile }),
  applications: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/provider/applications${qs ? `?${qs}` : ''}`);
  },
  applicationDetail: (id) => api.get(`/provider/applications/${id}`),
  reviewApplication: (id, data) => api.post(`/provider/applications/${id}/review`, data),
  shortlist: (id, value) => api.post(`/provider/applications/${id}/shortlist`, { value }),
  shortlisted: () => api.get('/provider/shortlisted'),
  disbursements: () => api.get('/provider/disbursements'),
  releaseDisbursement: (id) => api.post(`/provider/disbursements/${id}/release`),
  addNote: (id, note) => api.post(`/provider/applications/${id}/notes`, { note }),
  getNotes: (id) => api.get(`/provider/applications/${id}/notes`),
  bulkStatus: (ids, to, note) => api.post('/provider/applications/bulk-status', { ids, to, note }),
  createAward: (id, amount, note) => api.post(`/provider/applications/${id}/award`, { amount, note }),
  updateAward: (id, data) => api.patch(`/provider/awards/${id}`, data),
  awards: () => api.get('/provider/awards'),
  exportCSV: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    const token = apiConfig.getToken();
    return fetch(`${getBaseUrl()}/provider/applications/export${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/csv, application/json',
      },
    });
  },
};

api.verification = {
  queue: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/verification/queue${qs ? `?${qs}` : ''}`);
  },
  claim: (id) => api.post(`/verification/documents/${id}/claim`),
  release: (id) => api.post(`/verification/documents/${id}/release`),
  reassign: (id, verifierId) => api.post(`/verification/documents/${id}/reassign`, { verifierId }),
  documentDetail: (id) => api.get(`/verification/documents/${id}`),
  review: (id, data) => api.post(`/verification/documents/${id}/review`, data),
  flag: (id, reason) => api.post(`/verification/documents/${id}/flag`, { reason }),
  stats: () => api.get('/verification/stats'),
  myWork: () => api.get('/verification/mywork'),
  fileUrl: (id) => `${getBaseUrl()}/verification/documents/${id}/file`,
  preferences: () => api.get('/verification/preferences'),
  updatePreferences: (data) => api.put('/verification/preferences', data),
};

api.student = {
  // Dashboard & counters
  dashboard: () => api.get('/student/dashboard'),
  counters: () => api.get('/student/counters'),

  // Account & Security
  account: {
    get: () => api.get('/student/account'),
    update: (data) => api.patch('/student/account', data),
    changeEmail: (newEmail) => api.post('/student/account/email', { newEmail }),
    confirmEmail: (code) => api.post('/student/account/email/confirm', { code }),
    changePassword: (currentPassword, newPassword) =>
      api.post('/student/account/password', { currentPassword, newPassword }),
    logoutAll: () => api.post('/student/account/logout-all'),
    getPreferences: () => api.get('/student/account/preferences'),
    updatePreferences: (preferences) => api.put('/student/account/preferences', { preferences }),
    delete: (password) => api.post('/student/account/delete', { password }),
  },

  // Profile (Personal, Academic, Financial)
  profile: {
    get: () => api.get('/student/profile'),
    updateSection: (section, data) => api.put(`/student/profile/${section}`, data),
    getHistory: () => api.get('/student/profile/history'),
  },

  // Documents
  documents: {
    types: () => api.get('/student/documents/types'),
    list: () => api.get('/student/documents'),
    history: (id) => api.get(`/student/documents/${id}/history`),
    upload: (formData) => api.upload('/student/documents/upload', formData),
    confirm: (id, confirmedValues) =>
      api.post(`/student/documents/${id}/confirm`, { confirmedValues }),
    delete: (id) => api.delete(`/student/documents/${id}`),
    fileUrl: (id) => `${getBaseUrl()}/student/documents/${id}/file`,
  },

  // Discovery & Eligibility
  scholarships: (params = {}) => {
    const cleanParams = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        cleanParams[k] = v;
      }
    }
    const qs = new URLSearchParams(cleanParams).toString();
    return api.get(`/student/scholarships${qs ? `?${qs}` : ''}`);
  },
  eligibility: (id) => api.get(`/student/scholarships/${id}/eligibility`),
  checklist: (id) => api.get(`/student/scholarships/${id}/checklist`),
  compare: (ids = []) => {
    const cleanIds = Array.isArray(ids) ? ids.join(',') : ids;
    return api.get(`/student/scholarships/compare?ids=${encodeURIComponent(cleanIds)}`);
  },
  save: (scholarshipId) => api.post('/student/saved-scholarships', { scholarshipId }),
  unsave: (scholarshipId) =>
    api.delete(`/student/saved-scholarships/${encodeURIComponent(scholarshipId)}`),
  ask: (id, question) => api.post(`/student/scholarships/${id}/ask`, { question }),

  // Applications
  applications: {
    list: (params = {}) => {
      const cleanParams = {};
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          cleanParams[k] = v;
        }
      }
      const qs = new URLSearchParams(cleanParams).toString();
      return api.get(`/student/applications${qs ? `?${qs}` : ''}`);
    },
    get: (id) => api.get(`/student/applications/${id}`),
    createDraft: (scholarshipId) => api.post('/student/applications', { scholarshipId }),
    autosave: (id, answers) => api.put(`/student/applications/${id}`, { answers }),
    readiness: (id) => api.get(`/student/applications/${id}/readiness`),
    submit: (id) => api.post(`/student/applications/${id}/submit`),
    withdraw: (id, reason) => api.post(`/student/applications/${id}/withdraw`, { reason }),
  },

  // Notifications
  notifications: {
    list: (params = {}) => {
      const cleanParams = {};
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          cleanParams[k] = v;
        }
      }
      const qs = new URLSearchParams(cleanParams).toString();
      return api.get(`/student/notifications${qs ? `?${qs}` : ''}`);
    },
    markRead: (id) => api.patch(`/student/notifications/${id}/read`, {}),
    markAllRead: () => api.post('/student/notifications/read-all', {}),
  },

  // Privacy & Consents
  privacy: {
    export: () => api.get('/student/privacy/export'),
    consents: () => api.get('/student/privacy/consents'),
    updateConsent: (purpose, granted) =>
      api.put('/student/privacy/consents', { purpose, granted }),
  },
};

export default api;
