/**
 * Student Portal Controllers
 * Dedicated controller for each frontend page in the Student Portal:
 * 1. studentOverviewController      - StudentOverviewPage.js
 * 2. studentProfileController       - ProfilePanel.js
 * 3. studentScholarshipsController  - StudentScholarshipsPage.js
 * 4. studentApplicationsController  - StudentApplicationsPage.js & ApplicationFormModal.js
 * 5. studentDocumentsController     - StudentDocumentsPage.js
 * 6. studentNotificationsController - StudentNotificationsPage.js
 * 7. studentAssistantController     - StudentAskAIPage.js
 */

export { studentOverviewController, studentDashboardCache, invalidateStudentCache } from "./studentOverviewController.js";
export { studentProfileController } from "./studentProfileController.js";
export { studentScholarshipsController } from "./studentScholarshipsController.js";
export { studentApplicationsController } from "./studentApplicationsController.js";
export { studentDocumentsController, handleDocUpload } from "./studentDocumentsController.js";
export { studentNotificationsController } from "./studentNotificationsController.js";
export { studentAssistantController } from "./studentAssistantController.js";

// Default bundle
import studentOverviewController from "./studentOverviewController.js";
import studentProfileController from "./studentProfileController.js";
import studentScholarshipsController from "./studentScholarshipsController.js";
import studentApplicationsController from "./studentApplicationsController.js";
import studentDocumentsController from "./studentDocumentsController.js";
import studentNotificationsController from "./studentNotificationsController.js";
import studentAssistantController from "./studentAssistantController.js";

export default {
  overview: studentOverviewController,
  profile: studentProfileController,
  scholarships: studentScholarshipsController,
  applications: studentApplicationsController,
  documents: studentDocumentsController,
  notifications: studentNotificationsController,
  assistant: studentAssistantController,
};
