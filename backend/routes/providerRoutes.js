import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import {
  providerOverviewController,
  providerScholarshipsController,
  providerApplicationsController,
  providerShortlistController,
  providerDisbursementController,
  providerRuleBuilderController,
  providerSettingsController,
} from "../controllers/provider/index.js";
import { invalidateStudentCache } from "./studentRoutes.js";

const router = Router();

// Protect all provider routes: provider, admin, superadmin
router.use(requireAuth, requireRole("provider", "admin", "superadmin"));
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// ── 1. Organization Profile & Settings ───────────────────────────────────────
router.get("/profile", providerSettingsController.getSettings);
router.put("/profile", providerSettingsController.updateSettings);
router.get("/settings", providerSettingsController.getSettings);
router.put("/settings", providerSettingsController.updateSettings);

// ── 2. Provider Dashboard Overview ───────────────────────────────────────────
router.get("/dashboard", providerOverviewController.getOverview);
router.get("/overview", providerOverviewController.getOverview);

// ── 3. Scholarship Programs Management ────────────────────────────────────────
router.get("/scholarships", providerScholarshipsController.getScholarships);
router.post("/scholarships", providerScholarshipsController.createScholarship);
router.put("/scholarships/:id", providerScholarshipsController.updateScholarship);
router.patch("/scholarships/:id", providerScholarshipsController.updateScholarship);
router.delete("/scholarships/:id", providerScholarshipsController.deleteScholarship);
router.post("/scholarships/:id/close", providerScholarshipsController.closeScholarship);
router.post("/scholarships/:id/duplicate", providerScholarshipsController.duplicateScholarship);

// ── 4. Eligibility Rule Matrix ───────────────────────────────────────────────
router.get("/rules", providerRuleBuilderController.getRules);
router.post("/rules/validate", providerRuleBuilderController.validateRules);
router.post("/rules/preview", providerRuleBuilderController.previewRules);

// ── 5. Applications & Candidate Review ───────────────────────────────────────
router.get("/applications", providerApplicationsController.getApplications);
router.get("/applications/export", providerApplicationsController.exportCSV);
router.get("/applications/export.csv", providerApplicationsController.exportCSV);
router.get("/applications/:id", providerApplicationsController.getApplicationDetail);
router.post("/applications/:id/review", providerApplicationsController.reviewApplication);
router.post("/applications/:id/shortlist", providerApplicationsController.shortlistApplication);

// ── 6. Shortlisted & Awarded Scholars ─────────────────────────────────────────
router.get("/shortlisted", providerShortlistController.getShortlisted);

// ── 7. Awards & Grant Disbursement Tracking (DBT) ─────────────────────────────
router.get("/disbursements", providerDisbursementController.getDisbursements);
router.post("/disbursements/:id/release", providerDisbursementController.releasePayment);
router.get("/awards", providerDisbursementController.getDisbursements);
router.post("/applications/:id/award", providerApplicationsController.reviewApplication);
router.patch("/awards/:id", providerDisbursementController.releasePayment);
router.post("/awards/:id/release", providerDisbursementController.releasePayment);

export { invalidateStudentCache };
export default router;
