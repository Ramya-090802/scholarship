/**
 * Migration 001: Add amount and amount_period to existing Scholarship records
 * Run: node backend/migrations/001_add_amount_period.js
 */

import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "backend", ".env") });
if (!process.env.MONGODB_URI) {
  dotenv.config();
}

import Scholarship from "../models/Scholarship.js";

export const version = "001";
export const name = "001_add_amount_period.js";

export async function up(customMongoose = mongoose) {
  const res = await Scholarship.updateMany(
    {
      $or: [
        { amount: { $exists: false } },
        { amountPeriod: { $exists: false } },
        { status: { $exists: false } },
      ],
    },
    {
      $set: {
        amount: 50000,
        amountPeriod: "year",
        status: "published",
        isActive: true,
      },
    }
  );

  console.log(`Updated ${res.modifiedCount || res.nModified || 0} scholarship records.`);

  // Ensure indexes are built
  if (Scholarship.syncIndexes) {
    await Scholarship.syncIndexes();
  }
}

// CLI runner if executed directly
if (process.argv[1] && process.argv[1].endsWith("001_add_amount_period.js")) {
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI missing in .env");
    process.exit(1);
  }
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => up())
    .then(() => {
      console.log("Migration 001 completed successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}

export default { version, name, up };
