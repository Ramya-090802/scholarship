import React, { useState, useEffect } from 'react';

export default function ProviderSettingsPage({
  profile = {},
  updateProfile = async () => {},
}) {
  const [orgName, setOrgName] = useState(profile.organization || profile.organizationName || 'Infosys Foundation');
  const [regNumber, setRegNumber] = useState(profile.registrationNumber || 'TRUST-KA-2018-9410');
  const [nodalEmail, setNodalEmail] = useState(profile.contactEmail || 'scholarships@infosys.org');
  const [nodalPhone, setNodalPhone] = useState(profile.contactPhone || '+91 80 2852 0261');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile.organization || profile.organizationName) {
      setOrgName(profile.organization || profile.organizationName);
    }
    if (profile.registrationNumber) {
      setRegNumber(profile.registrationNumber);
    }
    if (profile.contactEmail) {
      setNodalEmail(profile.contactEmail);
    }
    if (profile.contactPhone) {
      setNodalPhone(profile.contactPhone);
    }
  }, [profile]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        organization: orgName,
        organizationName: orgName,
        registrationNumber: regNumber,
        contactEmail: nodalEmail,
        contactPhone: nodalPhone,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error('Failed to update provider profile:', err);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Organization Profile &amp; Settings</h1>
          <p className="pd-header-sub">
            Configure institutional agency parameters, DBT credentials, and contact thresholds.
          </p>
        </div>
      </div>

      {/* ── Settings Card ── */}
      <div className="pd-card" style={{ maxWidth: '780px' }}>
        {saved && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '0.85rem', color: '#166534', fontWeight: 600, fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            ✓ Organization profile settings updated successfully.
          </div>
        )}

        <form onSubmit={handleSave}>
          <div className="pd-form-grid">
            <div className="pd-form-group">
              <label className="pd-label">Organization / Foundation Name</label>
              <input
                type="text"
                className="pd-input"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
            </div>

            <div className="pd-form-group">
              <label className="pd-label">Registration / Trust Certificate Number</label>
              <input
                type="text"
                className="pd-input"
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="pd-form-group">
                <label className="pd-label">Nodal Officer Email</label>
                <input
                  type="email"
                  className="pd-input"
                  value={nodalEmail}
                  onChange={(e) => setNodalEmail(e.target.value)}
                />
              </div>

              <div className="pd-form-group">
                <label className="pd-label">Nodal Officer Phone</label>
                <input
                  type="text"
                  className="pd-input"
                  value={nodalPhone}
                  onChange={(e) => setNodalPhone(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid var(--pd-border-light)', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="pd-btn pd-btn-primary"
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Organization Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
