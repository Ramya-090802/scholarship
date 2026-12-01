/**
 * Migration 010: Student Applications & History Tracking
 * - Synchronizes indexes for Application and ApplicationHistory
 */

import mongoose from "mongoose";
import Application from "../models/Application.js";
import ApplicationHistory from "../models/ApplicationHistory.js";

export const version = "010";
export const name = "010_student_applications.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 010: Student Applications & History Tracking...");

  await Application.syncIndexes();
  await ApplicationHistory.syncIndexes();

  console.log("✓ Synchronized indexes for Application and ApplicationHistory.");
}

export default {
  version,
  name,
  up,
};
