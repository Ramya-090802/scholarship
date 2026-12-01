/**
 * Shared Timezone Utilities for Scholarship Navigator AI
 * Configured default: Asia/Kolkata
 */

export const DEFAULT_TIMEZONE = process.env.TIMEZONE || "Asia/Kolkata";

/**
 * Returns the configured server timezone
 * @returns {string}
 */
export function getTimezone() {
  return process.env.TIMEZONE || DEFAULT_TIMEZONE;
}

/**
 * Calculates calendar days left until a deadline date in the configured timezone.
 * Returns:
 *   > 0: deadline is in the future (X days left)
 *   0: deadline is today
 *   < 0: deadline has passed (expired)
 *   null: invalid or missing deadline
 *
 * @param {Date|string} deadlineDate
 * @param {string} [timeZone]
 * @returns {number|null}
 */
export function getDaysLeft(deadlineDate, timeZone = getTimezone()) {
  if (!deadlineDate) return null;
  const now = new Date();
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const [todayY, todayM, todayD] = formatter.format(now).split("-").map(Number);
    const [deadY, deadM, deadD] = formatter.format(new Date(deadlineDate)).split("-").map(Number);

    const todayUtc = Date.UTC(todayY, todayM - 1, todayD);
    const deadUtc = Date.UTC(deadY, deadM - 1, deadD);

    return Math.round((deadUtc - todayUtc) / (24 * 60 * 60 * 1000));
  } catch (err) {
    const diffMs = new Date(deadlineDate).getTime() - now.getTime();
    return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  }
}

/**
 * Formats a Date in the configured timezone (YYYY-MM-DD)
 * @param {Date|string} date
 * @param {string} [timeZone]
 * @returns {string}
 */
export function formatDateInTimezone(date = new Date(), timeZone = getTimezone()) {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(new Date(date));
  } catch {
    return new Date(date).toISOString().split("T")[0];
  }
}

/**
 * Calculates calendar days elapsed since a past date in the configured timezone.
 * Returns non-negative integer or null if missing.
 * @param {Date|string} pastDate
 * @param {string} [timeZone]
 * @returns {number|null}
 */
export function getDaysSince(pastDate, timeZone = getTimezone()) {
  if (!pastDate) return null;
  const now = new Date();
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const [todayY, todayM, todayD] = formatter.format(now).split("-").map(Number);
    const [pastY, pastM, pastD] = formatter.format(new Date(pastDate)).split("-").map(Number);

    const todayUtc = Date.UTC(todayY, todayM - 1, todayD);
    const pastUtc = Date.UTC(pastY, pastM - 1, pastD);

    return Math.max(0, Math.round((todayUtc - pastUtc) / (24 * 60 * 60 * 1000)));
  } catch {
    const diffMs = now.getTime() - new Date(pastDate).getTime();
    return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
  }
}

export default {
  DEFAULT_TIMEZONE,
  getTimezone,
  getDaysLeft,
  getDaysSince,
  formatDateInTimezone,
};
