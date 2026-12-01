/**
 * System-wide Permission Definitions and Role-to-Permission Mapping
 * Implements Least Privilege across Student, Provider, Verifier, Admin, and Superadmin portals.
 */

export const ROLE_PERMISSIONS = {
  superadmin: ["*"], // Superadmin possesses all permissions across all domains

  admin: [
    // Users & Roles
    "user:read",
    "user:manage",
    "user:step_up",
    "access_request:review",

    // Providers
    "provider:read",
    "provider:verify",
    "provider:suspend",

    // Scholarships & Rules
    "scholarship:read",
    "scholarship:approve",
    "scholarship:rollback",
    "scholarship:unpublish",
    "scholarship:versions",
    "scholarship:diff",
    "scholarship:impact",

    // Applications & Verifications
    "application:read_all",
    "application:status_all",
    "document:review",
    "document:flag_clear",
    "verifiers:stats",

    // Audit & Security
    "audit:read",
    "audit:verify",
    "audit:export",
    "analytics:read",
    "security:events",

    // System Settings & Health
    "settings:read",
    "settings:manage",
    "system:read",
  ],

  provider: [
    "provider:profile",
    "provider:dashboard",
    "scholarship:create",
    "scholarship:edit",
    "scholarship:submit",
    "scholarship:close",
    "scholarship:duplicate",
    "scholarship:delete_own",
    "scholarship:read_own",
    "rules:preview",
    "rules:validate",
    "application:read_own",
    "application:decide_own",
    "application:shortlist",
    "application:note",
    "application:bulk_status",
    "application:export",
    "award:create",
    "award:manage",
    "award:read",
  ],

  verifier: [
    "document:claim",
    "document:release",
    "document:review",
    "document:flag",
    "document:file_read",
    "verification:queue",
    "verification:stats",
  ],

  student: [
    "profile:manage",
    "application:create",
    "application:read_own",
    "application:withdraw",
    "document:upload",
    "document:confirm",
    "scholarship:read",
    "scholarship:save",
    "dashboard:read",
    "counters:read",
  ],
};

/**
 * Checks whether a role possesses a specific permission
 * @param {string} role
 * @param {string} permission
 * @returns {boolean}
 */
export function hasPermission(role, permission) {
  if (!role) return false;
  const permissions = ROLE_PERMISSIONS[role] || [];
  if (permissions.includes("*")) return true;
  return permissions.includes(permission);
}

export default {
  ROLE_PERMISSIONS,
  hasPermission,
};
