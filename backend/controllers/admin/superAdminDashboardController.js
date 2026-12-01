import {
  adminOverviewController,
  adminUsersController,
  adminScholarshipsController,
  adminAuditController,
  adminAnalyticsController,
  adminSettingsController,
  adminAccessRequestsController,
  adminController,
} from "./index.js";

export {
  adminOverviewController,
  adminUsersController,
  adminScholarshipsController,
  adminAuditController,
  adminAnalyticsController,
  adminSettingsController,
  adminAccessRequestsController,
};

export const superAdminDashboardController = adminController;

export default superAdminDashboardController;
