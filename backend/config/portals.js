/**
 * Portals Configuration for Scholarship Navigator AI
 * Configures the 4 portals in order matching the design mockup.
 */

export const PORTALS_CONFIG = [
  {
    key: "student",
    title: "Student Portal",
    loginPath: "/login?portal=student",
    access: "open",
  },
  {
    key: "verifier",
    title: "Verifier Portal",
    loginPath: "/login?portal=verifier",
    access: "approval",
  },
  {
    key: "provider",
    title: "Provider Portal",
    loginPath: "/login?portal=provider",
    access: "approval",
  },
  {
    key: "admin",
    title: "Superadmin Portal",
    loginPath: "/login?portal=admin",
    access: "invitation",
  },
];

export default PORTALS_CONFIG;
