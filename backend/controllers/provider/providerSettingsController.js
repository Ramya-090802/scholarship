import ProviderProfile from "../../models/ProviderProfile.js";
import User from "../../models/User.js";
import { formatError } from "../../utils/pagination.js";
import { sanitizeString } from "../../utils/validation.js";

/**
 * Controller for Provider Organization Profile & Settings Page
 */
export const providerSettingsController = {
  /**
   * Get organization profile and settings
   */
  async getSettings(req, res) {
    try {
      const providerId = req.user._id;
      let profile = await ProviderProfile.findOne({ userId: providerId }).lean();

      if (!profile) {
        profile = await ProviderProfile.create({
          userId: providerId,
          organization: req.user.name || "Infosys Foundation",
          registrationNumber: "TRUST-KA-2018-9410",
          contactEmail: req.user.email || "scholarships@infosys.org",
          contactPhone: "+91 80 2852 0261",
          type: "trust",
          verified: true,
        });
      }

      return res.json({
        ok: true,
        profile: {
          organization: profile.organization || "Infosys Foundation",
          organizationName: profile.organization || "Infosys Foundation",
          registrationNumber: profile.registrationNumber || "TRUST-KA-2018-9410",
          contactEmail: profile.contactEmail || req.user.email || "scholarships@infosys.org",
          contactPhone: profile.contactPhone || "+91 80 2852 0261",
          website: profile.website || "",
          type: profile.type || "trust",
        },
      });
    } catch (err) {
      console.error("Get provider settings error:", err);
      return res.status(500).json(formatError("Failed to fetch provider settings.", "settings_failed"));
    }
  },

  /**
   * Update organization profile and settings
   */
  async updateSettings(req, res) {
    try {
      const providerId = req.user._id;
      const {
        organization,
        organizationName,
        registrationNumber,
        contactEmail,
        contactPhone,
        website,
      } = req.body;

      const org = organization || organizationName;

      let profile = await ProviderProfile.findOne({ userId: providerId });
      if (!profile) {
        profile = new ProviderProfile({ userId: providerId, type: "trust" });
      }

      if (org) profile.organization = sanitizeString(org.trim());
      if (registrationNumber) profile.registrationNumber = sanitizeString(registrationNumber.trim());
      if (contactEmail) profile.contactEmail = contactEmail.trim().toLowerCase();
      if (contactPhone) profile.contactPhone = sanitizeString(contactPhone.trim());
      if (website) profile.website = website.trim();

      await profile.save();

      return res.json({
        ok: true,
        message: "Organization profile settings updated successfully.",
        profile: {
          organization: profile.organization,
          organizationName: profile.organization,
          registrationNumber: profile.registrationNumber,
          contactEmail: profile.contactEmail,
          contactPhone: profile.contactPhone,
          website: profile.website,
        },
      });
    } catch (err) {
      console.error("Update provider settings error:", err);
      return res.status(500).json(formatError("Failed to update organization settings.", "update_failed"));
    }
  },
};

export default providerSettingsController;
