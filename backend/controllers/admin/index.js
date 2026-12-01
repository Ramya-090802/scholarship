import adminOverviewController from "./adminOverviewController.js";
import adminUsersController from "./adminUsersController.js";
import adminScholarshipsController from "./adminScholarshipsController.js";
import adminAuditController from "./adminAuditController.js";
import adminAnalyticsController from "./adminAnalyticsController.js";
import adminSettingsController from "./adminSettingsController.js";
import adminAccessRequestsController from "./adminAccessRequestsController.js";

export {
  adminOverviewController,
  adminUsersController,
  adminScholarshipsController,
  adminAuditController,
  adminAnalyticsController,
  adminSettingsController,
  adminAccessRequestsController,
};

export const adminController = {
  ...adminOverviewController,
  ...adminUsersController,
  ...adminScholarshipsController,
  ...adminAuditController,
  ...adminAnalyticsController,
  ...adminSettingsController,
  ...adminAccessRequestsController,
};

export const superAdminDashboardController = adminController;

export default adminController;
