import React from 'react';

export default function AdminAnalyticsPage({ stats = {} }) {
  const topStates = Array.isArray(stats.topStates) && stats.topStates.length > 0
    ? stats.topStates
    : [];

  const educationLevels = Array.isArray(stats.educationLevels) && stats.educationLevels.length > 0
    ? stats.educationLevels
    : [];

  const weeklyTrend = Array.isArray(stats.weeklyTrend) && stats.weeklyTrend.length > 0
    ? stats.weeklyTrend
    : Array.isArray(stats.registrationTrend) && stats.registrationTrend.length > 0
    ? stats.registrationTrend
    : Array.isArray(stats.weeklyRegistrations) && stats.weeklyRegistrations.length > 0
    ? stats.weeklyRegistrations.map((d) => ({ day: d.week || d.day, count: d.count || 0 }))
    : [
        { day: 'Mon', count: 0 },
        { day: 'Tue', count: 0 },
        { day: 'Wed', count: 0 },
        { day: 'Thu', count: 0 },
        { day: 'Fri', count: 0 },
        { day: 'Sat', count: 0 },
        { day: 'Sun', count: stats.totalApplications ?? 0 },
      ];

  const maxWeekly = Math.max(...weeklyTrend.map((d) => d.count || 0), 1);

  return (
    <div>
      {/* ── 6 KPI Cards in Analytics ── */}
      <div className="sadm-stats-grid-6">
        {/* Total Applications */}
        <div className="sadm-stat-card blue">
          <div className="sadm-stat-label">Total Applications</div>
          <div className="sadm-stat-number blue">
            {(stats.totalApplications ?? 0).toLocaleString()}
          </div>
          <div className="sadm-stat-trend">Cumulative submissions</div>
        </div>

        {/* Approval Rate */}
        <div className="sadm-stat-card green">
          <div className="sadm-stat-label">Approval Rate</div>
          <div className="sadm-stat-number green">
            {stats.approvalRate !== undefined ? `${stats.approvalRate}%` : '0%'}
          </div>
          <div className="sadm-stat-trend">Verification pass-thru</div>
        </div>

        {/* Rejection Rate */}
        <div className="sadm-stat-card red">
          <div className="sadm-stat-label">Rejection Rate</div>
          <div className="sadm-stat-number red">
            {stats.rejectionRate !== undefined ? `${stats.rejectionRate}%` : '0%'}
          </div>
          <div className="sadm-stat-trend">Doc non-compliance</div>
        </div>

        {/* Avg Processing Days */}
        <div className="sadm-stat-card gold">
          <div className="sadm-stat-label">Avg. Processing</div>
          <div className="sadm-stat-number gold">
            {stats.avgProcessingDays !== undefined ? `${stats.avgProcessingDays} d` : '0 d'}
          </div>
          <div className="sadm-stat-trend">Target: under 5 days</div>
        </div>

        {/* OCR Accuracy */}
        <div className="sadm-stat-card purple">
          <div className="sadm-stat-label">OCR Accuracy</div>
          <div className="sadm-stat-number purple">
            {stats.ocrAccuracy !== undefined ? `${stats.ocrAccuracy}%` : '0%'}
          </div>
          <div className="sadm-stat-trend">Field extraction confidence</div>
        </div>

        {/* Profile Drop-off */}
        <div className="sadm-stat-card amber">
          <div className="sadm-stat-label">Profile Drop-off</div>
          <div className="sadm-stat-number amber">
            {stats.profileDropOff !== undefined ? `${stats.profileDropOff}%` : '0%'}
          </div>
          <div className="sadm-stat-trend">Step 2 to step 4 friction</div>
        </div>
      </div>

      {/* ── Charts Row ── */}
      <div className="sadm-charts-row">
        {/* Weekly Registration Volume */}
        <div className="sadm-card" style={{ flex: 1, minWidth: '320px' }}>
          <div className="sadm-chart-title-wrap">
            <h3 className="sadm-chart-title">Weekly Application Intake</h3>
            <div className="sadm-chart-legend">
              <span className="sadm-legend-dot" style={{ background: 'var(--sadm-brand)' }} />
              <span style={{ fontSize: '0.8rem', color: 'var(--sadm-muted)' }}>New Applications / Day</span>
            </div>
          </div>

          <div className="sadm-vbar-container" style={{ height: '220px', display: 'flex', alignItems: 'flex-end', gap: '1rem', paddingTop: '1.5rem' }}>
            {weeklyTrend.map((item, idx) => {
              const hPct = Math.round(((item.count || 0) / maxWeekly) * 100);
              return (
                <div key={idx} className="sadm-vbar-col" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                  <span className="sadm-vbar-val" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-text)', marginBottom: '0.25rem' }}>
                    {item.count || 0}
                  </span>
                  <div
                    className="sadm-vbar-fill"
                    style={{
                      height: `${Math.max(hPct, 4)}%`,
                      width: '100%',
                      maxWidth: '36px',
                      background: 'var(--sadm-brand)',
                      borderRadius: '6px 6px 0 0',
                      transition: 'height 0.4s ease',
                    }}
                  />
                  <span className="sadm-vbar-label" style={{ fontSize: '0.75rem', color: 'var(--sadm-muted)', marginTop: '0.4rem', fontWeight: 600 }}>
                    {item.day}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Education Level Breakdown */}
        <div className="sadm-card" style={{ flex: 1, minWidth: '320px' }}>
          <div className="sadm-chart-title-wrap">
            <h3 className="sadm-chart-title">Applicant Education Distribution</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--sadm-muted)' }}>Target Audience</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {educationLevels.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--sadm-muted)', fontSize: '0.86rem' }}>
                No student education level data recorded yet.
              </div>
            ) : (
              educationLevels.map((lvl, idx) => (
                <div key={idx} className="sadm-hbar-row">
                  <div className="sadm-hbar-header" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.3rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--sadm-text)' }}>{lvl.label || lvl.level}</span>
                    <span style={{ fontWeight: 700, color: 'var(--sadm-muted)' }}>{lvl.pct}%</span>
                  </div>
                  <div className="sadm-hbar-track" style={{ height: '8px', background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                    <div
                      className="sadm-hbar-fill"
                      style={{
                        width: `${lvl.pct}%`,
                        height: '100%',
                        background: idx === 0 ? 'var(--sadm-brand)' : idx === 1 ? '#0ea5e9' : idx === 2 ? '#8b5cf6' : '#f59e0b',
                        borderRadius: 4,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Top States Coverage Row ── */}
      <div className="sadm-card">
        <div className="sadm-chart-title-wrap">
          <h3 className="sadm-chart-title">Geographical Coverage by Indian State</h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--sadm-muted)' }}>Pan-India Ingestion Distribution</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginTop: '1rem' }}>
          {topStates.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2rem', color: 'var(--sadm-muted)', fontSize: '0.86rem' }}>
              No state demographic data recorded yet.
            </div>
          ) : (
            topStates.map((st, i) => (
              <div key={i} style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--sadm-text)' }}>{st.state}</span>
                  <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--sadm-brand)' }}>{st.pct}%</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--sadm-muted)', marginBottom: '0.4rem' }}>
                  {(st.count || 0).toLocaleString()} registered scholars
                </div>
                <div style={{ height: '6px', background: '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(10, st.pct))}%`,
                      maxWidth: '100%',
                      height: '100%',
                      background: 'var(--sadm-brand)',
                      borderRadius: 3,
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
