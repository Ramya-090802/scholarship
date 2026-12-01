/**
 * Notification Service for Scholarship Navigator AI
 * Manages in-app notifications and email dispatch respecting user preferences.
 * Security & account notifications always deliver and cannot be opted out of.
 */

import Notification from "../models/Notification.js";
import NotificationPreference, { NOTIFICATION_PREFERENCE_KEYS } from "../models/NotificationPreference.js";
import User from "../models/User.js";
import { sendNotificationEmail } from "../src/utils/mail.js";

/**
 * Send notification to a user with preference gating
 * @param {object} options
 * @param {string|object} options.userId - Target user ID
 * @param {string} options.key - Notification preference key or type ('application_updates', 'document_updates', 'deadline_reminders', 'new_matches', 'security', 'account', 'system')
 * @param {string} options.title - Notification title
 * @param {string} options.message - Notification message body
 * @param {string} [options.link] - Actionable URL or route link
 * @param {string} [options.scholarshipId] - Associated scholarship ID
 * @param {string} [options.applicationId] - Associated application ID
 * @param {object} [options.data] - Additional contextual data
 * @returns {Promise<{ deliveredInApp: boolean, deliveredEmail: boolean }>}
 */
export async function notify({
  userId,
  key = "system",
  category: inputCategory,
  type: inputType,
  title,
  message,
  link = null,
  scholarshipId = null,
  applicationId = null,
  data = null,
  metadata = null,
  dedupeKey = null
}) {
  if (!userId || !title || !message) {
    throw new Error("userId, title, and message are required for notifications.");
  }

  const uId = String(userId._id || userId);
  const prefKey = inputCategory && key === "system" ? inputCategory : key;
  const isSecurity = ["security", "account"].includes(prefKey);

  // If deduplication key provided, avoid delivering duplicate
  if (dedupeKey) {
    const existing = await Notification.findOne({ userId: uId, dedupeKey });
    if (existing) {
      return { deliveredInApp: false, deliveredEmail: false, deduplicated: true };
    }
  }

  // Map key to Notification model category and type
  let category = prefKey;
  let type = inputType || "system";

  if (prefKey === "application_updates" || prefKey === "application") {
    category = prefKey;
    type = inputType || "application";
  } else if (prefKey === "document_updates" || prefKey === "document") {
    category = prefKey;
    type = inputType || "document";
  } else if (prefKey === "deadline_reminders" || prefKey === "deadline") {
    category = prefKey;
    type = inputType || "deadline";
  } else if (prefKey === "new_matches" || prefKey === "match") {
    category = prefKey;
    type = inputType || "match";
  } else if (isSecurity) {
    category = prefKey;
    type = inputType || prefKey;
  }

  let inAppAllowed = true;
  let emailAllowed = true;

  // If not mandatory security, check user preferences
  if (!isSecurity && NOTIFICATION_PREFERENCE_KEYS.includes(prefKey)) {
    const pref = await NotificationPreference.findOne({ userId: uId, key: prefKey });
    if (pref) {
      inAppAllowed = Boolean(pref.inApp);
      emailAllowed = Boolean(pref.email);
    }
  }

  let deliveredInApp = false;
  let deliveredEmail = false;

  // 1. Deliver in-app notification
  if (inAppAllowed) {
    try {
      await Notification.create({
        userId: uId,
        title,
        message,
        type,
        category,
        scholarshipId: scholarshipId || undefined,
        applicationId: applicationId || undefined,
        dedupeKey: dedupeKey || undefined,
        read: false
      });
      deliveredInApp = true;
    } catch (err) {
      console.error("In-app notification delivery error:", err.message);
    }
  }

  // 2. Deliver email notification
  if (emailAllowed) {
    try {
      const user = await User.findById(uId).select("email name");
      if (user && user.email) {
        const mailRes = await sendNotificationEmail(user.email, {
          title,
          message,
          link,
          isSecurity,
        });
        deliveredEmail = Boolean(mailRes?.ok);
      }
    } catch (err) {
      console.error("Email notification delivery error:", err.message);
    }
  }

  return { deliveredInApp, deliveredEmail };
}

export default { notify };
