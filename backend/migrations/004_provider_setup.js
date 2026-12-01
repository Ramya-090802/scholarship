/**
 * Migration 004: Provider Setup
 * - Ensures status and createdBy on existing scholarships
 * - Synchronizes indexes for ProviderProfile, ApplicationEvaluation, ApplicationNote, Award
 */

import mongoose from "mongoose";
import Scholarship from "../models/Scholarship.js";
import ProviderProfile from "../models/ProviderProfile.js";
import ApplicationEvaluation from "../models/ApplicationEvaluation.js";
import ApplicationNote from "../models/ApplicationNote.js";
import Award from "../models/Award.js";

export const version = "004";
export const name = "004_provider_setup.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 004: Provider Setup...");

  // 1. Backfill status for scholarships if needed
  await Scholarship.updateMany(
    { status: { $exists: false } },
    { $set: { status: "published" } }
  );

  // 2. Sync indexes across provider models
  await ProviderProfile.syncIndexes();
  await ApplicationEvaluation.syncIndexes();
  await ApplicationNote.syncIndexes();
  await Award.syncIndexes();
  await Scholarship.syncIndexes();

  console.log("✓ Provider models and indexes synchronized.");
}

export default {
  version,
  name,
  up,
};
