/**
 * Migration 002: Foundation Setup
 * - Sets default tokenVersion for Users
 * - Sets default version and shortlisted for Applications
 * - Initializes tamper-evident hash chain on existing AuditLogs
 * - Seeds default system settings
 * - Synchronizes all indexes
 */

import mongoose from "mongoose";
import User from "../models/User.js";
import Application from "../models/Application.js";
import AuditLog from "../models/AuditLog.js";
import Setting, { DEFAULT_SETTINGS } from "../models/Setting.js";
import { computeAuditHash, GENESIS_HASH } from "../services/audit.js";

export const version = "002";
export const name = "002_foundation.js";

export async function up(customMongoose = mongoose) {
  console.log("Running Migration 002: Foundation...");

  // 1. Users: tokenVersion default to 1
  const userRes = await User.updateMany(
    { tokenVersion: { $exists: false } },
    { $set: { tokenVersion: 1 } }
  );
  console.log(`Updated ${userRes.modifiedCount || userRes.nModified || 0} user records with tokenVersion.`);

  // 2. Applications: version = 1, shortlisted = false
  const appRes = await Application.updateMany(
    {
      $or: [
        { version: { $exists: false } },
        { shortlisted: { $exists: false } },
      ],
    },
    {
      $set: {
        version: 1,
        shortlisted: false,
      },
    }
  );
  console.log(`Updated ${appRes.modifiedCount || appRes.nModified || 0} application records with version & shortlisted.`);

  // 3. Audit Logs: Initialize hash chain for unchained existing rows
  const unchainedLogs = await AuditLog.find({
    $or: [{ hash: { $exists: false } }, { hash: null }, { sequence: { $exists: false } }],
  }).sort({ createdAt: 1 });

  if (unchainedLogs.length > 0) {
    console.log(`Initializing hash chain on ${unchainedLogs.length} existing audit log records...`);
    let prevHash = GENESIS_HASH;
    let seq = 1;

    // Check if there are already some chained logs
    const lastChained = await AuditLog.findOne({ sequence: { $exists: true } }).sort({ sequence: -1 });
    if (lastChained) {
      seq = lastChained.sequence + 1;
      prevHash = lastChained.hash;
    }

    for (const log of unchainedLogs) {
      const hash = computeAuditHash({
        sequence: seq,
        prevHash,
        actorId: log.actorId,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        details: log.details,
        ip: log.ip,
        timestamp: log.createdAt || new Date(),
      });

      // Update directly via MongoDB driver bypass hook for initial migration
      await AuditLog.collection.updateOne(
        { _id: log._id },
        {
          $set: {
            sequence: seq,
            prevHash,
            hash,
          },
        }
      );

      prevHash = hash;
      seq++;
    }
    console.log(`✓ Audit log hash chain initialized successfully.`);
  }

  // 4. Default Settings
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await Setting.findOne({ key });
    if (!existing) {
      await Setting.create({ key, value });
    }
  }
  console.log(`✓ System settings verified.`);

  // 5. Synchronize indexes
  const models = [User, Application, AuditLog, Setting];
  for (const m of models) {
    if (m.syncIndexes) {
      await m.syncIndexes();
    }
  }
  console.log(`✓ Collection indexes synchronized.`);
}

export default { version, name, up };
