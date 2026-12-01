import mongoose from "mongoose";

export const NOTIFICATION_PREFERENCE_KEYS = [
  "application_updates",
  "document_updates",
  "deadline_reminders",
  "new_matches",
];

const notificationPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    key: {
      type: String,
      enum: NOTIFICATION_PREFERENCE_KEYS,
      required: true,
    },
    inApp: {
      type: Boolean,
      default: true,
    },
    email: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

notificationPreferenceSchema.index({ userId: 1, key: 1 }, { unique: true });

const NotificationPreference = mongoose.model(
  "NotificationPreference",
  notificationPreferenceSchema
);

export default NotificationPreference;
