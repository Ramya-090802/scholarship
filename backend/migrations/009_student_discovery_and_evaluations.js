/**
 * Migration 009: Student Discovery, Evaluations & Questions
 * - Synchronizes indexes for SavedScholarship, StudentEvaluation, and StudentQuestion.
 */

import mongoose from "mongoose";
import SavedScholarship from "../models/SavedScholarship.js";
import StudentEvaluation from "../models/StudentEvaluation.js";
import StudentQuestion from "../models/StudentQuestion.js";

export const version = "009";
export const name = "009_student_discovery_and_evaluations.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 009: Student Discovery, Evaluations & Questions...");

  await SavedScholarship.syncIndexes();
  await StudentEvaluation.syncIndexes();
  await StudentQuestion.syncIndexes();

  console.log("✓ Synchronized indexes for SavedScholarship, StudentEvaluation, and StudentQuestion.");
}

export default {
  version,
  name,
  up,
};
