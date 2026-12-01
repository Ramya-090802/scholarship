import providerOverviewController from "./providerOverviewController.js";
import providerScholarshipsController from "./providerScholarshipsController.js";
import providerApplicationsController from "./providerApplicationsController.js";
import providerShortlistController from "./providerShortlistController.js";
import providerDisbursementController from "./providerDisbursementController.js";
import providerRuleBuilderController from "./providerRuleBuilderController.js";
import providerSettingsController from "./providerSettingsController.js";

export {
  providerOverviewController,
  providerScholarshipsController,
  providerApplicationsController,
  providerShortlistController,
  providerDisbursementController,
  providerRuleBuilderController,
  providerSettingsController,
};

/**
 * Composite controller for backwards-compatibility
 */
export const providerController = {
  // Overview
  getDashboard: providerOverviewController.getOverview,
  getOverview: providerOverviewController.getOverview,

  // Scholarships
  getScholarships: providerScholarshipsController.getScholarships,
  createScholarship: providerScholarshipsController.createScholarship,
  updateScholarship: providerScholarshipsController.updateScholarship,
  deleteScholarship: providerScholarshipsController.deleteScholarship,
  duplicateScholarship: providerScholarshipsController.duplicateScholarship,

  // Applications
  getApplications: providerApplicationsController.getApplications,
  getApplicationDetail: providerApplicationsController.getApplicationDetail,
  reviewApplication: providerApplicationsController.reviewApplication,
  shortlistApplication: providerApplicationsController.shortlistApplication,
  exportCSV: providerApplicationsController.exportCSV,

  // Shortlisted
  getShortlisted: providerShortlistController.getShortlisted,

  // Disbursements & Awards
  getDisbursements: providerDisbursementController.getDisbursements,
  releasePayment: providerDisbursementController.releasePayment,
  getAwards: providerDisbursementController.getDisbursements,
  createAward: providerApplicationsController.reviewApplication,
  updateAward: providerDisbursementController.releasePayment,

  // Rule Builder
  getRules: providerRuleBuilderController.getRules,
  validateRules: providerRuleBuilderController.validateRules,
  previewRules: providerRuleBuilderController.previewRules,

  // Settings
  getProfile: providerSettingsController.getSettings,
  updateProfile: providerSettingsController.updateSettings,
  getSettings: providerSettingsController.getSettings,
  updateSettings: providerSettingsController.updateSettings,
};

export default providerController;
