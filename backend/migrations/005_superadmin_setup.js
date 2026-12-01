/**
 * Migration 005: Superadmin Setup
 * - Ensures all system settings exist
 * - Synchronizes all indexes across Users, AuditLogs, Scholarships
 */

import mongoose from "mongoose";
import Setting, { DEFAULT_SETTINGS } from "../models/Setting.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import Scholarship from "../models/Scholarship.js";

export const version = "005";
export const name = "005_superadmin_setup.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 005: Superadmin Setup...");

  // 1. Ensure all default settings
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await Setting.findOne({ key });
    if (!existing) {
      await Setting.create({ key, value });
    }
  }

  // 2. Sync indexes
  await User.syncIndexes();
  await AuditLog.syncIndexes();
  await Scholarship.syncIndexes();
  await Setting.syncIndexes();

  console.log("✓ Superadmin models and settings verified.");
}

export default {
  version,
  name,
  up,
};
