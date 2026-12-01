import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    sequence: {
      type: Number,
      required: true,
      unique: true,
      index: true
    },

    prevHash: {
      type: String,
      required: true
    },

    hash: {
      type: String,
      required: true,
      index: true
    },

    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true
    },

    action: { type: String, required: true, index: true },

    targetType: { type: String, index: true },

    targetId: { type: String, index: true },

    details: { type: mongoose.Schema.Types.Mixed, default: {} },

    ip: { type: String }
  },
  { timestamps: true }
);

// ─── Tamper-Evident Immutability: Block UPDATE and DELETE ─────────────────────
auditLogSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "findByIdAndUpdate"],
  function (next) {
    const err = new Error("Tamper-evident audit logs are immutable. UPDATE is blocked.");
    err.code = "AUDIT_LOG_IMMUTABLE";
    return next ? next(err) : Promise.reject(err);
  }
);

auditLogSchema.pre(
  ["deleteOne", "deleteMany", "findOneAndDelete", "findOneAndRemove", "findByIdAndDelete"],
  function (next) {
    const err = new Error("Tamper-evident audit logs are immutable. DELETE is blocked.");
    err.code = "AUDIT_LOG_IMMUTABLE";
    return next ? next(err) : Promise.reject(err);
  }
);

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
