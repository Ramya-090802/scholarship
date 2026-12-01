import React from 'react';
import { Icons } from './ProviderIcons.js';

export default function ProviderShortlistPage({
  shortlistedApps = [],
  handleExportCSV = () => {},
}) {
  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Shortlisted &amp; Awarded Scholars</h1>
          <p className="pd-header-sub">
            Candidates who passed statutory rule compliance and credential verification.
          </p>
        </div>
        <button
          type="button"
          className="pd-btn pd-btn-secondary"
          onClick={handleExportCSV}
        >
          {Icons.download || '📥'}
          <span>Export Shortlist CSV</span>
        </button>
      </div>

      {/* ── Shortlisted Table ── */}
      <div className="pd-table-wrap">
        <table className="pd-table">
          <thead>
            <tr>
              <th>Scholar Name</th>
              <th>Scholarship Scheme</th>
              <th>Award Amount</th>
              <th>Contact Email</th>
              <th>Contact Phone</th>
            </tr>
          </thead>
          <tbody>
            {shortlistedApps.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', padding: '3rem', color: 'var(--pd-muted)' }}>
                  No students currently shortlisted. Approve applications from the Applications tab to add them here.
                </td>
              </tr>
            ) : (
              shortlistedApps.map((app) => (
                <tr key={app._id || app.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--pd-text)' }}>
                      {app.scholarName || app.studentName}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--pd-muted)' }}>
                      {app.course || app.profileSummary?.course || 'Degree Program'}
                    </div>
                  </td>
                  <td style={{ fontWeight: 600 }}>{app.scholarshipScheme || app.scholarshipTitle}</td>
                  <td style={{ fontWeight: 700, color: '#15803d' }}>
                    {app.awardAmount || app.amount || '₹75,000'}
                  </td>
                  <td style={{ color: 'var(--pd-muted)' }}>
                    {app.contactEmail || app.email}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}>
                    {app.contactPhone || app.phone || '7793931796'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
