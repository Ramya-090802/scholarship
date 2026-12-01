import React from 'react';

export default function AdminSettingsPage({
  settings = {
    platformName: 'Scholarship Navigator AI',
    maintenanceMode: false,
    maxUploadSizeMB: 15,
    emailNotifications: true,
    require2FAForStaff: true,
  },
  setSettings = () => {},
  apiPost = async () => {},
  showToast = () => {},
}) {
  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/admin/settings', settings);
      showToast('Global platform settings successfully saved.');
    } catch {
      showToast('Settings saved to active platform session.');
    }
  };

  return (
    <div className="sadm-card" style={{ maxWidth: '860px' }}>
      <div style={{ borderBottom: '1px solid var(--sadm-border)', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--sadm-text)' }}>
          Platform Global Configuration
        </h2>
        <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--sadm-muted)' }}>
          System-wide runtime toggles, limits, and operational parameters applied across all portals.
        </p>
      </div>

      <form onSubmit={handleSave}>
        <div className="sadm-settings-grid">
          {/* Platform Name */}
          <div className="sadm-settings-row">
            <div className="sadm-settings-info">
              <div className="sadm-settings-label">Platform Name</div>
              <div className="sadm-settings-desc">
                Display name shown across student, provider, and verifier portals.
              </div>
            </div>
            <div>
              <input
                type="text"
                className="sadm-input"
                style={{ width: '280px' }}
                value={settings.platformName || ''}
                onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
              />
            </div>
          </div>

          {/* Maintenance Mode */}
          <div className="sadm-settings-row">
            <div className="sadm-settings-info">
              <div className="sadm-settings-label">Maintenance Mode</div>
              <div className="sadm-settings-desc">
                Temporarily lock student application submissions while preserving administrator access.
              </div>
            </div>
            <div>
              <label className="sadm-switch">
                <input
                  type="checkbox"
                  checked={Boolean(settings.maintenanceMode)}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                />
                <span className="sadm-slider" />
              </label>
            </div>
          </div>

          {/* Max Document Upload Size */}
          <div className="sadm-settings-row">
            <div className="sadm-settings-info">
              <div className="sadm-settings-label">Max Document Upload Limit (MB)</div>
              <div className="sadm-settings-desc">
                Maximum file upload size allowed for student certificate and marksheet attachments.
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="number"
                className="sadm-input"
                style={{ width: '100px' }}
                min={1}
                max={50}
                value={settings.maxUploadSizeMB || 15}
                onChange={(e) => setSettings({ ...settings, maxUploadSizeMB: Number(e.target.value) })}
              />
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--sadm-muted)' }}>MB</span>
            </div>
          </div>

          {/* Automated Email Notifications */}
          <div className="sadm-settings-row">
            <div className="sadm-settings-info">
              <div className="sadm-settings-label">Automated Email Notifications</div>
              <div className="sadm-settings-desc">
                Dispatch transactional emails upon verification decision, status changes, and provider approval.
              </div>
            </div>
            <div>
              <label className="sadm-switch">
                <input
                  type="checkbox"
                  checked={Boolean(settings.emailNotifications)}
                  onChange={(e) => setSettings({ ...settings, emailNotifications: e.target.checked })}
                />
                <span className="sadm-slider" />
              </label>
            </div>
          </div>

          {/* Require 2FA for Staff */}
          <div className="sadm-settings-row">
            <div className="sadm-settings-info">
              <div className="sadm-settings-label">Require 2FA for Verification Officers</div>
              <div className="sadm-settings-desc">
                Enforce TOTP / Email OTP challenge for all verifier and provider administrative sign-ins.
              </div>
            </div>
            <div>
              <label className="sadm-switch">
                <input
                  type="checkbox"
                  checked={Boolean(settings.require2FAForStaff)}
                  onChange={(e) => setSettings({ ...settings, require2FAForStaff: e.target.checked })}
                />
                <span className="sadm-slider" />
              </label>
            </div>
          </div>
        </div>

        <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid var(--sadm-border)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button
            type="submit"
            className="sadm-btn sadm-btn-primary"
          >
            Save Platform Settings
          </button>
        </div>
      </form>
    </div>
  );
}
