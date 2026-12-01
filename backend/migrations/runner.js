/**
 * Versioned Database Migration Runner
 * Discovers and applies pending migrations sequentially and idempotently.
 *
 * Run: node backend/migrations/runner.js
 */

import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import mongoose from "mongoose";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
if (!process.env.MONGODB_URI) {
  dotenv.config();
}

import SchemaMigration from "../models/SchemaMigration.js";

/**
 * Runs all pending migrations in order
 * @param {import("mongoose").Mongoose} [customMongoose]
 * @returns {Promise<{ applied: string[], alreadyApplied: string[] }>}
 */
export async function runMigrations(customMongoose = mongoose) {
  if (customMongoose.connection.readyState === 0) {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI environment variable is required to run migrations.");
    }
    await customMongoose.connect(process.env.MONGODB_URI);
  }

  const files = fs
    .readdirSync(__dirname)
    .filter((file) => /^\d+.*\.js$/.test(file) && !file.includes("runner"))
    .sort();

  const appliedMigrations = await SchemaMigration.find().sort({ version: 1 });
  const appliedSet = new Set(appliedMigrations.map((m) => m.version));

  const newlyApplied = [];
  const alreadyApplied = [];

  for (const file of files) {
    const versionMatch = file.match(/^(\d+)/);
    const version = versionMatch ? versionMatch[1] : file;

    if (appliedSet.has(version)) {
      alreadyApplied.push(file);
      continue;
    }

    console.log(`Applying migration [${version}] ${file}...`);
    const filePath = path.join(__dirname, file);
    const migrationModule = await import(pathToFileURL(filePath).href);

    if (typeof migrationModule.up !== "function") {
      throw new Error(`Migration ${file} must export an async function 'up()'.`);
    }

    const start = Date.now();
    await migrationModule.up(customMongoose);
    const duration = Date.now() - start;

    await SchemaMigration.create({
      version,
      name: file,
      appliedAt: new Date(),
      executionTimeMs: duration,
    });

    newlyApplied.push(file);
    console.log(`✓ Migration [${version}] ${file} applied successfully (${duration}ms).`);
  }

  return { applied: newlyApplied, alreadyApplied };
}

// CLI runner
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMigrations()
    .then(({ applied, alreadyApplied }) => {
      console.log(`\nMigration run complete. Newly applied: ${applied.length}, Already up-to-date: ${alreadyApplied.length}.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}

export default runMigrations;
