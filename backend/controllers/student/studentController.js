import studentOverviewController from "./studentOverviewController.js";
import studentProfileController from "./studentProfileController.js";
import studentScholarshipsController from "./studentScholarshipsController.js";
import studentApplicationsController from "./studentApplicationsController.js";
import studentDocumentsController from "./studentDocumentsController.js";
import studentNotificationsController from "./studentNotificationsController.js";
import studentAssistantController from "./studentAssistantController.js";

export const studentController = {
  ...studentOverviewController,
  ...studentProfileController,
  ...studentScholarshipsController,
  ...studentApplicationsController,
  ...studentDocumentsController,
  ...studentNotificationsController,
  ...studentAssistantController,
};

export default studentController;
