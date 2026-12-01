import VerifierPreference from "../../models/VerifierPreference.js";
import User from "../../models/User.js";
import { formatError } from "../../utils/pagination.js";

/**
 * Controller for Verifier Preferences & Settings Page
 */
export const verifierPreferencesController = {
  /**
   * Get preferences for the logged-in verifier
   */
  async getPreferences(req, res) {
    try {
      const userId = req.user._id;
      let pref = await VerifierPreference.findOne({ userId }).lean();

      if (!pref) {
        pref = await VerifierPreference.create({
          userId,
          officerName: req.user.name || "Verifier Officer",
          department: "Central Verification Cell — Higher Education",
          confidenceThreshold: 75,
          autoAdvance: true,
        });
      }

      return res.json({
        ok: true,
        preferences: {
          name: pref.officerName || req.user.name || "Verifier Officer",
          department: pref.department || "Central Verification Cell — Higher Education",
          email: req.user.email || "",
          confidenceThreshold: pref.confidenceThreshold || 75,
          autoAdvance: pref.autoAdvance !== false,
        },
      });
    } catch (err) {
      console.error("Get verifier preferences error:", err);
      return res.status(500).json(formatError("Failed to fetch preferences.", "pref_fetch_failed"));
    }
  },

  /**
   * Save / update preferences for the logged-in verifier
   */
  async savePreferences(req, res) {
    try {
      const userId = req.user._id;
      const { name, department, confidenceThreshold, autoAdvance } = req.body;

      let pref = await VerifierPreference.findOne({ userId });
      if (!pref) {
        pref = new VerifierPreference({ userId });
      }

      if (name && typeof name === "string") {
        pref.officerName = name.trim();
        // Also update user's profile name if appropriate
        await User.findByIdAndUpdate(userId, { name: name.trim() });
      }
      if (department && typeof department === "string") {
        pref.department = department.trim();
      }
      if (typeof confidenceThreshold === "number") {
        pref.confidenceThreshold = Math.max(50, Math.min(99, confidenceThreshold));
      }
      if (typeof autoAdvance === "boolean") {
        pref.autoAdvance = autoAdvance;
      }

      await pref.save();

      return res.json({
        ok: true,
        message: "Officer preferences saved successfully.",
        preferences: {
          name: pref.officerName,
          department: pref.department,
          email: req.user.email || "",
          confidenceThreshold: pref.confidenceThreshold,
          autoAdvance: pref.autoAdvance,
        },
      });
    } catch (err) {
      console.error("Save verifier preferences error:", err);
      return res.status(500).json(formatError("Failed to save preferences.", "pref_save_failed"));
    }
  },
};

export default verifierPreferencesController;
