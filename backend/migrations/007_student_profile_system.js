/**
 * Migration 007: Student Profile System
 * - Synchronizes indexes for StudentProfile, ProfileFieldSource, ProfileHistory, and Consent models.
 */

import mongoose from "mongoose";
import StudentProfile from "../models/StudentProfile.js";
import ProfileFieldSource from "../models/ProfileFieldSource.js";
import ProfileHistory from "../models/ProfileHistory.js";
import Consent from "../models/Consent.js";

export const version = "007";
export const name = "007_student_profile_system.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 007: Student Profile System...");

  await StudentProfile.syncIndexes();
  await ProfileFieldSource.syncIndexes();
  await ProfileHistory.syncIndexes();
  await Consent.syncIndexes();

  console.log("✓ Synchronized indexes for StudentProfile, ProfileFieldSource, ProfileHistory, and Consent.");
}

export default {
  version,
  name,
  up,
};
