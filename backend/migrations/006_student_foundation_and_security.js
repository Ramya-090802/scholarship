/**
 * Migration 006: Student Foundation and Security
 * - Synchronizes indexes for User (tokenVersion, lastLoginAt), PasswordResetToken,
 *   NotificationPreference, and Notification models.
 * - Seeds default timezone in system settings if missing.
 */

import mongoose from "mongoose";
import User from "../models/User.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import NotificationPreference from "../models/NotificationPreference.js";
import Notification from "../models/Notification.js";
import Setting, { DEFAULT_SETTINGS } from "../models/Setting.js";

export const version = "006";
export const name = "006_student_foundation_and_security.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 006: Student Foundation and Security...");

  // 1. Ensure default timezone exists in settings
  const existingTz = await Setting.findOne({ key: "timezone" });
  if (!existingTz) {
    await Setting.create({
      key: "timezone",
      value: DEFAULT_SETTINGS.timezone || "Asia/Kolkata",
    });
    console.log("✓ Seeded default timezone (Asia/Kolkata) in settings.");
  }

  // 2. Synchronize indexes across student security models
  await User.syncIndexes();
  await PasswordResetToken.syncIndexes();
  await NotificationPreference.syncIndexes();
  await Notification.syncIndexes();

  console.log("✓ Synchronized indexes for User, PasswordResetToken, NotificationPreference, and Notification.");
}

export default {
  version,
  name,
  up,
};
