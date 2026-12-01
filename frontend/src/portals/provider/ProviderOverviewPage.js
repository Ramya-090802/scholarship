import React from 'react';
import { Icons } from './ProviderIcons.js';

export default function ProviderOverviewPage({
  scholarships = [],
  applications = [],
  overviewStats = {},
  applicationStats = null,
  setActiveNav = () => {},
  setDrawerApp = () => {},
  setScholarshipDrawerOpen = () => {},
  renderMatchBadge = () => null,
  renderStatusBadge = () => null,
}) {
  const activeProgramsCount =
    overviewStats.activePrograms ??
    overviewStats.totalScholarships ??
    scholarships.filter((s) => s.status === 'active' || s.status === 'published' || !s.status).length;
  const totalApplicantsCount =
    overviewStats.totalApplicants ??
    applicationStats?.total ??
    (overviewStats.totalApplications ?? applications.length);
  const selectedAwardedCount =
    overviewStats.selectedAwarded ??
    applications.filter((a) => a.status === 'approved' || a.status === 'awarded').length;
  const verifiedPassRate = overviewStats.verifiedPassRate || '85%';

  const upcomingDeadlinesList =
    overviewStats.upcomingDeadlines && overviewStats.upcomingDeadlines.length > 0
      ? overviewStats.upcomingDeadlines
      : scholarships.slice(0, 4);

  return (
    <div>
      <div className="pd-header-banner">
        <div>
          <h1>Provider Dashboard</h1>
          <p className="pd-header-sub">
            Monitor active grant schemes, applicant pipelines, and award disbursements.
          </p>
        </div>
      </div>

      {/* 4 Top KPI Cards */}
      <div className="pd-stats-grid">
        <div className="pd-stat-card">
          <div>
            <div className="pd-stat-label">Active Programs</div>
            <div className="pd-stat-number">{activeProgramsCount}</div>
            <div className="pd-stat-sub" style={{ color: 'var(--pd-brand)' }}>Live on Student Portal</div>
          </div>
          <div className="pd-stat-icon-wrap" style={{ background: 'rgba(31, 79, 216, 0.08)', color: 'var(--pd-brand)' }}>
            {Icons.programs}
          </div>
        </div>

        <div className="pd-stat-card">
          <div>
            <div className="pd-stat-label">Total Applicants</div>
            <div className="pd-stat-number">{totalApplicantsCount}</div>
            <div className="pd-stat-sub">Across all scholarships</div>
          </div>
          <div className="pd-stat-icon-wrap" style={{ background: 'rgba(31, 79, 216, 0.08)', color: 'var(--pd-brand)' }}>
            {Icons.applications}
          </div>
        </div>

        <div className="pd-stat-card">
          <div>
            <div className="pd-stat-label">Verified Pass-Rate</div>
            <div className="pd-stat-number">{verifiedPassRate}</div>
            <div className="pd-stat-sub" style={{ color: 'var(--pd-green)' }}>Criteria &amp; OCR validated</div>
          </div>
          <div className="pd-stat-icon-wrap" style={{ background: 'var(--pd-green-bg)', color: 'var(--pd-green)' }}>
            {Icons.check}
          </div>
        </div>

        <div className="pd-stat-card">
          <div>
            <div className="pd-stat-label">Selected / Awarded</div>
            <div className="pd-stat-number">{selectedAwardedCount}</div>
            <div className="pd-stat-sub" style={{ color: 'var(--pd-amber)' }}>Approved for disbursement</div>
          </div>
          <div className="pd-stat-icon-wrap" style={{ background: 'var(--pd-amber-bg)', color: 'var(--pd-amber)' }}>
            {Icons.shortlisted}
          </div>
        </div>
      </div>

      {/* Quick Action Banners */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div
          className="pd-card"
          style={{ marginBottom: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px', transition: 'box-shadow 0.2s' }}
          onClick={() => {
            setScholarshipDrawerOpen(true);
            setActiveNav('programs');
          }}
        >
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(31, 79, 216, 0.1)', color: 'var(--pd-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {Icons.plus}
          </div>
          <div>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700 }}>Create New Scholarship</h4>
            <p style={{ fontSize: '0.78rem', color: 'var(--pd-muted)', margin: 0 }}>Deploy new grant program with custom rules.</p>
          </div>
        </div>

        <div
          className="pd-card"
          style={{ marginBottom: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px', transition: 'box-shadow 0.2s' }}
          onClick={() => setActiveNav('rule-builder')}
        >
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(31, 79, 216, 0.1)', color: 'var(--pd-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {Icons.ruleBuilder}
          </div>
          <div>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700 }}>Candidate Rule Studio</h4>
            <p style={{ fontSize: '0.78rem', color: 'var(--pd-muted)', margin: 0 }}>Formulate and test eligibility criteria.</p>
          </div>
        </div>

        <div
          className="pd-card"
          style={{ marginBottom: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px', transition: 'box-shadow 0.2s' }}
          onClick={() => setActiveNav('applications')}
        >
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(31, 79, 216, 0.1)', color: 'var(--pd-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {Icons.applications}
          </div>
          <div>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700 }}>Review Applications</h4>
            <p style={{ fontSize: '0.78rem', color: 'var(--pd-muted)', margin: 0 }}>Audit verified documents and render awards.</p>
          </div>
        </div>
      </div>

      {/* Main Grid: Recent Applications & Deadlines */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
        {/* Recent Applications Table */}
        <div className="pd-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--pd-border-light)' }}>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Recent Scholarship Applications</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--pd-muted)', margin: 0 }}>Incoming applicants from student portal</p>
            </div>
            <button
              type="button"
              className="pd-btn pd-btn-secondary pd-btn-sm"
              onClick={() => setActiveNav('applications')}
            >
              View all ({applications.length}) →
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: 'var(--pd-bg)', borderBottom: '1px solid var(--pd-border)', fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--pd-muted)' }}>
                  <th style={{ padding: '10px 16px' }}>Applicant</th>
                  <th style={{ padding: '10px 16px' }}>Match Score</th>
                  <th style={{ padding: '10px 16px' }}>Program</th>
                  <th style={{ padding: '10px 16px' }}>Status</th>
                  <th style={{ padding: '10px 16px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: 'var(--pd-muted)' }}>
                      No applications submitted yet.
                    </td>
                  </tr>
                ) : (
                  applications.slice(0, 5).map((app) => (
                    <tr key={app._id || app.id} style={{ borderBottom: '1px solid var(--pd-border-light)' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--pd-text)' }}>{app.studentName}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--pd-muted)' }}>{app.email}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>{renderMatchBadge(app.matchScore)}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--pd-muted)', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {app.scholarshipTitle}
                      </td>
                      <td style={{ padding: '12px 16px' }}>{renderStatusBadge(app.status)}</td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="pd-btn pd-btn-secondary pd-btn-sm"
                          onClick={() => setDrawerApp(app)}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="pd-card">
          <div style={{ borderBottom: '1px solid var(--pd-border-light)', paddingBottom: '12px', marginBottom: '14px' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Upcoming Deadlines</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--pd-muted)', margin: 0 }}>Active programs closing soon</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {upcomingDeadlinesList.slice(0, 4).map((sch, i) => (
              <div key={sch._id || sch.id || i} style={{ padding: '12px', background: 'var(--pd-bg)', borderRadius: '8px', border: '1px solid var(--pd-border-light)' }}>
                <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--pd-text)', marginBottom: '4px' }}>{sch.title}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--pd-muted)' }}>
                  <span>Closes: {sch.deadline || '31 Dec 2025'}</span>
                  <span style={{ fontWeight: 700, color: 'var(--pd-brand)' }}>{sch.amount || '₹50,000'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
