/**
 * Tamper-Evident Audit Logging Service
 * Implements a SHA-256 hash-chained immutable audit ledger.
 */

import crypto from "crypto";
import AuditLog from "../models/AuditLog.js";

export const GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

/**
 * Computes deterministic SHA-256 hash of an audit log entry
 * @param {object} entry
 * @returns {string} hex digest
 */
export function computeAuditHash({
  sequence,
  prevHash,
  actorId,
  action,
  targetType,
  targetId,
  details,
  ip,
  timestamp,
}) {
  const content = [
    String(sequence),
    String(prevHash),
    actorId ? String(actorId) : "",
    String(action),
    targetType ? String(targetType) : "",
    targetId ? String(targetId) : "",
    JSON.stringify(details || {}),
    ip ? String(ip) : "",
    new Date(timestamp).toISOString(),
  ].join("|");

  return crypto.createHash("sha256").update(content).digest("hex");
}

/**
 * Appends a tamper-evident audit record
 * @param {object} params
 * @param {string} [params.actorId] - user ID performing the action
 * @param {string} params.action - action descriptor (e.g. 'user.create', 'scholarship.approve')
 * @param {string} [params.targetType] - entity type (e.g. 'User', 'Scholarship')
 * @param {string} [params.targetId] - entity ID
 * @param {object} [params.details] - context (excluding passwords, tokens, full doc contents)
 * @param {string} [params.ip] - client IP
 * @returns {Promise<object>} created audit log document
 */
export async function recordAudit({
  actorId = null,
  action,
  targetType = null,
  targetId = null,
  details = {},
  ip = null,
}) {
  if (!action) {
    throw new Error("Action is required for audit logging.");
  }

  // Sanitize details: never log passwords, tokens, or raw document content
  const sanitizedDetails = { ...(details || {}) };
  delete sanitizedDetails.password;
  delete sanitizedDetails.passwordHash;
  delete sanitizedDetails.token;
  delete sanitizedDetails.tokenHash;
  delete sanitizedDetails.secret;
  delete sanitizedDetails.buffer;
  delete sanitizedDetails.file;

  // Retrieve last log entry to determine sequence & prevHash
  const lastLog = await AuditLog.findOne().sort({ sequence: -1 });

  const sequence = lastLog ? lastLog.sequence + 1 : 1;
  const prevHash = lastLog ? lastLog.hash : GENESIS_HASH;
  const timestamp = new Date();

  const hash = computeAuditHash({
    sequence,
    prevHash,
    actorId,
    action,
    targetType,
    targetId,
    details: sanitizedDetails,
    ip,
    timestamp,
  });

  const entry = await AuditLog.create({
    sequence,
    prevHash,
    hash,
    actorId,
    action,
    targetType,
    targetId,
    details: sanitizedDetails,
    ip,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  return entry;
}

/**
 * Re-computes the entire audit hash chain and verifies integrity
 * @returns {Promise<{ verified: boolean, totalLogs: number, brokenRowId?: string, sequence?: number, error?: string }>}
 */
export async function verifyAuditChain() {
  const logs = await AuditLog.find().sort({ sequence: 1 });

  if (logs.length === 0) {
    return {
      ok: true,
      verified: true,
      totalLogs: 0,
      message: "Audit ledger is empty (valid).",
    };
  }

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < logs.length; i++) {
    const log = logs[i];
    const expectedSequence = i + 1;

    // Check sequence continuity
    if (log.sequence !== expectedSequence) {
      return {
        ok: false,
        verified: false,
        brokenRowId: String(log._id),
        sequence: log.sequence,
        error: `Sequence discontinuity at item ${i}: expected ${expectedSequence}, found ${log.sequence}`,
      };
    }

    // Check prevHash link
    if (log.prevHash !== expectedPrevHash) {
      return {
        ok: false,
        verified: false,
        brokenRowId: String(log._id),
        sequence: log.sequence,
        error: `Broken link at sequence ${log.sequence}: expected prevHash ${expectedPrevHash}, found ${log.prevHash}`,
      };
    }

    // Recompute and verify current hash
    const recomputedHash = computeAuditHash({
      sequence: log.sequence,
      prevHash: log.prevHash,
      actorId: log.actorId,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      details: log.details,
      ip: log.ip,
      timestamp: log.createdAt,
    });

    if (log.hash !== recomputedHash) {
      return {
        ok: false,
        verified: false,
        brokenRowId: String(log._id),
        sequence: log.sequence,
        error: `Tampering detected at sequence ${log.sequence}: hash mismatch. Record has been altered.`,
        expectedHash: recomputedHash,
        actualHash: log.hash,
      };
    }

    expectedPrevHash = log.hash;
  }

  return {
    ok: true,
    verified: true,
    totalLogs: logs.length,
    headHash: expectedPrevHash,
    message: `All ${logs.length} audit logs verified successfully. Chain intact.`,
  };
}

export default {
  GENESIS_HASH,
  computeAuditHash,
  recordAudit,
  verifyAuditChain,
};
