import studentOverviewController, { studentDashboardCache, invalidateStudentCache } from "./studentOverviewController.js";

export { studentDashboardCache, invalidateStudentCache };
export const studentDashboardController = studentOverviewController;
export default studentDashboardController;
