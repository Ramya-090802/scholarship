import React from 'react';

export default function VerifierSettingsPage({
  verifierSettings = {
    name: 'Verifier Officer',
    department: 'Central Verification Cell — Higher Education',
    email: '',
    confidenceThreshold: 75,
    autoAdvance: true,
  },
  setVerifierSettings = () => {},
  handleSaveSettings = () => {},
  settingsNotice = false,
}) {
  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="vd-header-banner">
        <div>
          <h1>Verifier Preferences & Thresholds</h1>
          <p className="vd-header-sub">
            Adjust OCR confidence sensitivity, review workflow triggers, and workstation credentials.
          </p>
        </div>
      </div>

      {/* ── Settings Card ── */}
      <div className="vd-card" style={{ maxWidth: '780px' }}>
        {settingsNotice && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '0.85rem', color: '#166534', fontWeight: 600, fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            ✓ Preferences saved successfully.
          </div>
        )}

        <form onSubmit={handleSaveSettings}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--vd-text)', marginBottom: '0.35rem' }}>
                Officer Name
              </label>
              <input
                type="text"
                className="vd-input"
                style={{ width: '100%' }}
                value={verifierSettings.name}
                onChange={(e) => setVerifierSettings({ ...verifierSettings, name: e.target.value })}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--vd-text)', marginBottom: '0.35rem' }}>
                Department / Assigned Verification Cell
              </label>
              <input
                type="text"
                className="vd-input"
                style={{ width: '100%' }}
                value={verifierSettings.department}
                onChange={(e) => setVerifierSettings({ ...verifierSettings, department: e.target.value })}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--vd-text)' }}>
                  OCR Confidence Warning Threshold
                </label>
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--vd-brand)' }}>
                  {verifierSettings.confidenceThreshold}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={95}
                style={{ width: '100%', accentColor: 'var(--vd-brand)' }}
                value={verifierSettings.confidenceThreshold}
                onChange={(e) => setVerifierSettings({ ...verifierSettings, confidenceThreshold: Number(e.target.value) })}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--vd-muted)', display: 'block', marginTop: '0.25rem' }}>
                Fields extracted with confidence below this value will display high-visibility warning flags.
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.5rem' }}>
              <input
                type="checkbox"
                id="autoAdvanceCheck"
                style={{ width: '16px', height: '16px', accentColor: 'var(--vd-brand)' }}
                checked={verifierSettings.autoAdvance}
                onChange={(e) => setVerifierSettings({ ...verifierSettings, autoAdvance: e.target.checked })}
              />
              <label htmlFor="autoAdvanceCheck" style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--vd-text)', cursor: 'pointer' }}>
                Auto-advance to next applicant document upon verdict submission
              </label>
            </div>
          </div>

          <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid var(--vd-border-light)', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="vd-btn vd-btn-primary"
            >
              Save Officer Preferences
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
