/**
 * Migration 011: Make StudentProfile.category nullable
 * - Allows missing category to be detected reliably (default null instead of "General")
 * - Converts empty-string categories and untouched default profiles (profileCompletion === 0) to null
 */

import mongoose from "mongoose";
import StudentProfile from "../models/StudentProfile.js";

export const version = "011";
export const name = "011_nullable_student_category.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 011: Nullable StudentProfile.category...");

  const Model = customMongoose.models.StudentProfile || StudentProfile;
  await Model.updateMany(
    {
      $or: [
        { category: "" },
        { category: "Prefer not to say" },
        { category: "General", profileCompletion: 0 },
      ],
    },
    { $set: { category: null } }
  );

  await Model.syncIndexes();
  console.log("✓ Updated unset StudentProfile.category records to null.");
}

export default {
  version,
  name,
  up,
};
