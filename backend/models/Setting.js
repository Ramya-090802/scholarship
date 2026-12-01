/**
 * System Settings Model
 * Stores system-wide configuration with allowed configuration keys.
 */

import mongoose from "mongoose";

export const ALLOWED_SETTING_KEYS = [
  "platformName",
  "maintenanceMode",
  "maxUploadSizeMB",
  "emailNotifications",
  "require2FAForStaff",
  "maxUploadMb",
  "timezone",
  "supportEmail",
  "reminderDays",
  "verifierSlaHours",
  "claimMinutes",
];

export const DEFAULT_SETTINGS = {
  platformName: "Scholarship Navigator AI",
  maintenanceMode: false,
  maxUploadSizeMB: 15,
  emailNotifications: true,
  require2FAForStaff: true,
  maxUploadMb: 15,
  timezone: "Asia/Kolkata",
  supportEmail: "support@scholarshipnavigator.ai",
  reminderDays: [7, 3, 1],
  verifierSlaHours: 48,
  claimMinutes: 30,
};

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    value: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

const Setting = mongoose.model("Setting", settingSchema);

export default Setting;
