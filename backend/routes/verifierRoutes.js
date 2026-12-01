import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import {
  verifierQueueController,
  verifierReviewController,
  verifierHistoryController,
  verifierPreferencesController,
} from "../controllers/verifier/index.js";
import { invalidateStudentCache } from "./studentRoutes.js";

const router = Router();

// Protect all verifier routes: verifier, admin, superadmin
router.use(requireAuth, requireRole("verifier", "admin", "superadmin"));
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// ── 1. Work Queue & Queue Statistics ─────────────────────────────────────────
router.get("/queue", verifierQueueController.getQueue);
router.get("/stats", verifierQueueController.getQueueStats);

// ── 2. Document Review & Claim Lifecycle ──────────────────────────────────────
router.post("/documents/:id/claim", verifierReviewController.claimDocument);
router.post("/documents/:id/release", verifierReviewController.releaseDocument);
router.post("/documents/:id/reassign", requireRole("admin", "superadmin"), verifierReviewController.reassignDocument);
router.get("/documents/:id", verifierReviewController.getDocumentDetail);
router.get("/documents/:id/file", verifierReviewController.serveFile);
router.post("/documents/:id/review", verifierReviewController.reviewDocument);
router.post("/documents/:id/flag", verifierReviewController.flagDocument);

// ── 3. Reviewed Documents History (My Work) ───────────────────────────────────
router.get("/mywork", verifierHistoryController.getHistory);
router.get("/history", verifierHistoryController.getHistory);

// ── 4. Verifier Preferences & Settings ───────────────────────────────────────
router.get("/preferences", verifierPreferencesController.getPreferences);
router.put("/preferences", verifierPreferencesController.savePreferences);
router.post("/preferences", verifierPreferencesController.savePreferences);

export { invalidateStudentCache };
export default router;
