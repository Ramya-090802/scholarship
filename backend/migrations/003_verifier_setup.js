/**
 * Migration 003: Verifier Setup
 * - Sets default dueAt (createdAt + 48 hours) for pending documents
 * - Ensures indexes for document verification queue and document corrections
 */

import mongoose from "mongoose";
import Document from "../models/Document.js";
import DocumentCorrection from "../models/DocumentCorrection.js";
import Setting from "../models/Setting.js";

export const version = "003";
export const name = "003_verifier_setup.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 003: Verifier Setup...");

  // 1. Fetch SLA setting
  const slaSetting = await Setting.findOne({ key: "verifierSlaHours" });
  const slaHours = (slaSetting && Number(slaSetting.value)) || 48;

  // 2. Backfill dueAt for documents without it
  const docs = await Document.find({ dueAt: { $exists: false } });
  let updatedCount = 0;

  for (const doc of docs) {
    const baseTime = doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now();
    doc.dueAt = new Date(baseTime + slaHours * 60 * 60 * 1000);
    if (doc.flagged === undefined) doc.flagged = false;
    await doc.save();
    updatedCount++;
  }

  console.log(`Updated ${updatedCount} documents with dueAt (SLA: ${slaHours}h).`);

  // 3. Ensure indexes on Document & DocumentCorrection
  await Document.syncIndexes();
  await DocumentCorrection.syncIndexes();
  console.log("✓ Document and DocumentCorrection indexes synchronized.");
}

export default {
  version,
  name,
  up,
};
