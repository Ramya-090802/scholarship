/**
 * Public Dashboard Configuration for Scholarship Navigator AI
 * Configures details for the 4 role-based dashboards.
 */

export const DASHBOARDS_CONFIG = [
  {
    role: "student",
    name: "Student dashboard",
    tagline: "Discover, check eligibility and track applications",
    audience: "Students and applicants",
    features: [
      "Profile completion and missing document alerts",
      "Official clause-by-clause eligibility checks",
      "Application tracking and deadline reminders",
    ],
    access: "open",
    canRequestAccess: false,
  },
  {
    role: "provider",
    name: "Scholarship provider dashboard",
    tagline: "Create scholarships, manage rules and review applicants",
    audience: "Government bodies, trusts and universities",
    features: [
      "Structured rule builder with live student preview",
      "Application review with approve, reject and document requests",
      "Shortlist and fund disbursement tracking",
    ],
    access: "approval",
    canRequestAccess: true,
  },
  {
    role: "verifier",
    name: "Verifier dashboard",
    tagline: "Audit documents and verify applicant data",
    audience: "Accredited verifiers and institution reviewers",
    features: [
      "Side-by-side document and OCR extraction comparison",
      "Low-confidence extraction field highlighting",
      "Fast approve, reject or re-upload request workflows",
    ],
    access: "approval",
    canRequestAccess: true,
  },
  {
    role: "admin",
    name: "Super admin dashboard",
    tagline: "Complete platform governance, security and audits",
    audience: "System administrators and platform managers",
    features: [
      "Provider and user account approvals",
      "Immutable eligibility decision audit logs",
      "System analytics and drop-off tracking",
    ],
    access: "invitation",
    canRequestAccess: false,
  },
];

export default DASHBOARDS_CONFIG;
