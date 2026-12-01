/**
 * Schema Migration Tracking Model
 * Records applied migrations for versioned, idempotent execution.
 */

import mongoose from "mongoose";

const schemaMigrationSchema = new mongoose.Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
    executionTimeMs: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

const SchemaMigration = mongoose.model("SchemaMigration", schemaMigrationSchema);

export default SchemaMigration;
