import Setting, { DEFAULT_SETTINGS, ALLOWED_SETTING_KEYS } from "../../models/Setting.js";
import { recordAudit } from "../../services/audit.js";
import { formatError } from "../../utils/pagination.js";

/**
 * Super Admin Settings Controller
 * Manages global platform configuration, runtime flags, file upload limits, and administrative controls.
 */
export const adminSettingsController = {
  /**
   * GET /api/admin/settings
   * Retrieves active platform configuration
   */
  async getSettings(req, res) {
    try {
      const records = await Setting.find().lean();
      const settings = { ...DEFAULT_SETTINGS };

      for (const r of records) {
        settings[r.key] = r.value;
      }

      return res.json({
        ok: true,
        settings,
      });
    } catch (err) {
      console.error("Get settings error:", err);
      return res.status(500).json(formatError("Failed to fetch platform settings.", "settings_fetch_failed"));
    }
  },

  /**
   * PUT or POST /api/admin/settings
   * Updates platform configuration parameters
   */
  async updateSettings(req, res) {
    try {
      const updates = req.body || {};
      const applied = {};

      for (const [key, value] of Object.entries(updates)) {
        // Only accept recognized keys or allow flexible string keys
        if (ALLOWED_SETTING_KEYS.includes(key)) {
          await Setting.findOneAndUpdate(
            { key },
            {
              $set: {
                value,
                updatedBy: req.user?._id || null,
                updatedAt: new Date(),
              },
            },
            { upsert: true, new: true }
          );
          applied[key] = value;
        }
      }

      // Sync maxUploadMb if maxUploadSizeMB is provided
      if (updates.maxUploadSizeMB) {
        await Setting.findOneAndUpdate(
          { key: "maxUploadMb" },
          { $set: { value: Number(updates.maxUploadSizeMB), updatedBy: req.user?._id || null } },
          { upsert: true }
        );
      }

      await recordAudit({
        actorId: req.user?._id,
        action: "settings.update",
        targetType: "Setting",
        targetId: null,
        details: applied,
        ip: req.ip,
      }).catch(() => null);

      // Return refreshed full settings object
      const allRecords = await Setting.find().lean();
      const fullSettings = { ...DEFAULT_SETTINGS };
      for (const r of allRecords) {
        fullSettings[r.key] = r.value;
      }

      return res.json({
        ok: true,
        settings: fullSettings,
        message: "Platform settings updated and persisted successfully.",
      });
    } catch (err) {
      console.error("Update settings error:", err);
      return res.status(500).json(formatError("Failed to update platform settings.", "settings_update_failed"));
    }
  },
};

export default adminSettingsController;
