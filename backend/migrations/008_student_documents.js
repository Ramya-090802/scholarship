/**
 * Migration 008: Student Documents Architecture
 * - Synchronizes Document indexes for fast versioned retrieval and status queries.
 * - Backfills version = 1 for any legacy unversioned documents.
 */

import mongoose from "mongoose";
import Document from "../models/Document.js";

export const version = "008";
export const name = "008_student_documents.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 008: Student Documents Architecture...");

  await Document.syncIndexes();

  // Backfill version = 1 on documents where version is not set
  const result = await Document.updateMany(
    { version: { $exists: false } },
    { $set: { version: 1 } }
  );

  console.log(`✓ Synchronized Document indexes and backfilled ${result.modifiedCount || 0} unversioned documents.`);
}

export default {
  version,
  name,
  up,
};
