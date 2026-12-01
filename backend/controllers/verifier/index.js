import verifierQueueController from "./verifierQueueController.js";
import verifierReviewController from "./verifierReviewController.js";
import verifierHistoryController from "./verifierHistoryController.js";
import verifierPreferencesController from "./verifierPreferencesController.js";

export {
  verifierQueueController,
  verifierReviewController,
  verifierHistoryController,
  verifierPreferencesController,
};

/**
 * Composite controller for backwards-compatibility
 */
export const verifierController = {
  // Queue & Stats
  getQueue: verifierQueueController.getQueue,
  getStats: verifierQueueController.getQueueStats,
  getQueueStats: verifierQueueController.getQueueStats,

  // Review & Decisions
  claimDocument: verifierReviewController.claimDocument,
  releaseDocument: verifierReviewController.releaseDocument,
  reassignDocument: verifierReviewController.reassignDocument,
  getDocumentDetail: verifierReviewController.getDocumentDetail,
  serveFile: verifierReviewController.serveFile,
  reviewDocument: verifierReviewController.reviewDocument,
  flagDocument: verifierReviewController.flagDocument,

  // History
  getMyWork: verifierHistoryController.getHistory,
  getHistory: verifierHistoryController.getHistory,

  // Preferences
  getPreferences: verifierPreferencesController.getPreferences,
  savePreferences: verifierPreferencesController.savePreferences,
};

export default verifierController;
