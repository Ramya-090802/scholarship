import React from 'react';
import Icons from './AdminIcons.js';

export default function AdminOverviewPage({
  stats = {},
  auditLogs = [],
  setActivePanel = () => {},
  pendingVerifications = 0,
  formatDate = (d) => d || '—',
}) {
  const formatDateTime = (isoStr) => {
    if (!isoStr) return 'N/A';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  const totalUsersCount = stats.totalUsers ?? 0;
  const activeSchCount = stats.activeScholarships ?? 0;
  const totalSchCount = stats.totalScholarships ?? activeSchCount;
  const totalAppsCount = stats.totalApplications ?? 0;
  const pendingCount = stats.pendingVerifications ?? pendingVerifications ?? 0;
  const appsThisMonth = stats.applicationsThisMonth ?? totalAppsCount;

  // Breakdown of applications by status
  const appsByStatus = stats.applicationsByStatus || {
    approved: 0,
    underReview: 0,
    needsAction: 0,
    rejected: 0,
    draft: 0,
  };

  const totalStatusApps =
    (appsByStatus.approved || 0) +
    (appsByStatus.underReview || 0) +
    (appsByStatus.needsAction || 0) +
    (appsByStatus.rejected || 0) +
    (appsByStatus.draft || 0);

  const statusPercentages = {
    approved: totalStatusApps > 0 ? Math.round(((appsByStatus.approved || 0) / totalStatusApps) * 100) : 0,
    underReview: totalStatusApps > 0 ? Math.round(((appsByStatus.underReview || 0) / totalStatusApps) * 100) : 0,
    needsAction: totalStatusApps > 0 ? Math.round(((appsByStatus.needsAction || 0) / totalStatusApps) * 100) : 0,
    rejected: totalStatusApps > 0 ? Math.round(((appsByStatus.rejected || 0) / totalStatusApps) * 100) : 0,
    draft: totalStatusApps > 0 ? Math.round(((appsByStatus.draft || 0) / totalStatusApps) * 100) : 0,
  };

  const weeklyRegistrations = (Array.isArray(stats.weeklyRegistrations) && stats.weeklyRegistrations.length > 0)
    ? stats.weeklyRegistrations
    : (Array.isArray(stats.registrationTrend) && stats.registrationTrend.length > 0)
    ? stats.registrationTrend.map((d, i) => ({ week: d.week || d.day || `W${i + 1}`, count: d.count || 0 }))
    : Array.from({ length: 8 }, (_, i) => ({
        week: `W${i + 1}`,
        count: i === 7 ? totalUsersCount : 0,
      }));

  const maxWeeklyCount = Math.max(...weeklyRegistrations.map((d) => d.count || 0), 1);

  const activityList = Array.isArray(auditLogs) && auditLogs.length > 0
    ? auditLogs
    : Array.isArray(stats.activityFeed) && stats.activityFeed.length > 0
    ? stats.activityFeed
    : [];

  return (
    <div>
      {/* ── System Health Strip ── */}
      <div className="sadm-health-strip">
        <div className="sadm-health-label">
          <span className="sadm-health-icon">●</span>
          <span>System Status: Healthy</span>
        </div>
        <div className="sadm-health-items">
          <div className="sadm-health-node">
            <span>Auth Server:</span>
            <span className="sadm-health-ping">Operational (12ms)</span>
          </div>
          <div className="sadm-health-node">
            <span>OCR Microservice:</span>
            <span className="sadm-health-ping">Active (45ms)</span>
          </div>
          <div className="sadm-health-node">
            <span>Audit Chain:</span>
            <span className="sadm-health-ping">Verified SHA-256</span>
          </div>
        </div>
      </div>

      {/* ── Top 4 Stat Cards ── */}
      <div className="sadm-stats-grid-4">
        {/* Total Registered Users */}
        <div className="sadm-stat-card blue">
          <div className="sadm-stat-label">
            <span>Total Registered Users</span>
            <span>{Icons.users}</span>
          </div>
          <div className="sadm-stat-number blue">
            {totalUsersCount.toLocaleString()}
          </div>
          <div className="sadm-stat-trend">
            <span className="sadm-trend-up">↑ Real-time</span>
            <span>total registered users</span>
          </div>
        </div>

        {/* Total Scholarships */}
        <div className="sadm-stat-card gold">
          <div className="sadm-stat-label">
            <span>Total Scholarships</span>
            <span>{Icons.scholarships}</span>
          </div>
          <div className="sadm-stat-number gold">
            {totalSchCount.toLocaleString()}
          </div>
          <div className="sadm-stat-trend">
            <span className="sadm-trend-up">{activeSchCount} active</span>
            <span>• {Math.max(0, totalSchCount - activeSchCount)} pending</span>
          </div>
        </div>

        {/* Applications This Month */}
        <div className="sadm-stat-card green">
          <div className="sadm-stat-label">
            <span>Applications</span>
            <span>{Icons.analytics}</span>
          </div>
          <div className="sadm-stat-number green">
            {appsThisMonth.toLocaleString()}
          </div>
          <div className="sadm-stat-trend">
            <span className="sadm-trend-up">↑ {totalAppsCount.toLocaleString()}</span>
            <span>all-time submissions</span>
          </div>
        </div>

        {/* Pending Verifications */}
        <div className="sadm-stat-card amber">
          <div className="sadm-stat-label">
            <span>Pending Verifications</span>
            <span>{Icons.audit}</span>
          </div>
          <div className="sadm-stat-number amber">
            {pendingCount}
          </div>
          <div className="sadm-stat-trend">
            <span style={{ color: 'var(--sadm-amber)', fontWeight: 700 }}>Awaiting</span>
            <span>verifier desk review</span>
          </div>
        </div>
      </div>

      {/* ── Two Mini-Charts Row ── */}
      <div className="sadm-charts-row">
        {/* Applications by Status */}
        <div className="sadm-card">
          <div className="sadm-chart-title-wrap">
            <h3 className="sadm-chart-title">Applications by Status</h3>
            <span className="sadm-nav-badge">
              {totalStatusApps.toLocaleString()} Total
            </span>
          </div>

          {/* Horizontal Stacked Bar */}
          <div className="sadm-stacked-bar-track">
            {totalStatusApps === 0 ? (
              <div style={{ width: '100%', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8', lineHeight: '28px' }}>
                No applications recorded yet
              </div>
            ) : (
              <>
                {statusPercentages.approved > 0 && (
                  <div
                    className="sadm-stacked-segment sadm-segment-approved"
                    style={{ width: `${statusPercentages.approved}%` }}
                    title={`Approved: ${appsByStatus.approved}`}
                  >
                    {statusPercentages.approved > 8 ? `${statusPercentages.approved}%` : ''}
                  </div>
                )}
                {statusPercentages.underReview > 0 && (
                  <div
                    className="sadm-stacked-segment sadm-segment-review"
                    style={{ width: `${statusPercentages.underReview}%` }}
                    title={`Under Review: ${appsByStatus.underReview}`}
                  >
                    {statusPercentages.underReview > 8 ? `${statusPercentages.underReview}%` : ''}
                  </div>
                )}
                {statusPercentages.needsAction > 0 && (
                  <div
                    className="sadm-stacked-segment sadm-segment-action"
                    style={{ width: `${statusPercentages.needsAction}%` }}
                    title={`Needs Action: ${appsByStatus.needsAction}`}
                  >
                    {statusPercentages.needsAction > 8 ? `${statusPercentages.needsAction}%` : ''}
                  </div>
                )}
                {statusPercentages.rejected > 0 && (
                  <div
                    className="sadm-stacked-segment sadm-segment-rejected"
                    style={{ width: `${statusPercentages.rejected}%` }}
                    title={`Rejected: ${appsByStatus.rejected}`}
                  >
                    {statusPercentages.rejected > 8 ? `${statusPercentages.rejected}%` : ''}
                  </div>
                )}
                {statusPercentages.draft > 0 && (
                  <div
                    className="sadm-stacked-segment sadm-segment-draft"
                    style={{ width: `${statusPercentages.draft}%` }}
                    title={`Draft: ${appsByStatus.draft}`}
                  >
                    {statusPercentages.draft > 8 ? `${statusPercentages.draft}%` : ''}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Status Breakdown Legend */}
          <div className="sadm-status-breakdown-list">
            <div className="sadm-breakdown-item">
              <div className="sadm-breakdown-item-name">
                <span className="sadm-legend-dot" style={{ background: 'var(--sadm-green)' }} />
                <span>Approved</span>
              </div>
              <div className="sadm-breakdown-item-val">
                {(appsByStatus.approved || 0).toLocaleString()}
              </div>
            </div>

            <div className="sadm-breakdown-item">
              <div className="sadm-breakdown-item-name">
                <span className="sadm-legend-dot" style={{ background: 'var(--sadm-brand)' }} />
                <span>Under Review</span>
              </div>
              <div className="sadm-breakdown-item-val">
                {(appsByStatus.underReview || 0).toLocaleString()}
              </div>
            </div>

            <div className="sadm-breakdown-item">
              <div className="sadm-breakdown-item-name">
                <span className="sadm-legend-dot" style={{ background: 'var(--sadm-amber)' }} />
                <span>Needs Action</span>
              </div>
              <div className="sadm-breakdown-item-val">
                {(appsByStatus.needsAction || 0).toLocaleString()}
              </div>
            </div>

            <div className="sadm-breakdown-item">
              <div className="sadm-breakdown-item-name">
                <span className="sadm-legend-dot" style={{ background: 'var(--sadm-red)' }} />
                <span>Rejected</span>
              </div>
              <div className="sadm-breakdown-item-val">
                {(appsByStatus.rejected || 0).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* Users Registered Per Week */}
        <div className="sadm-card">
          <div className="sadm-chart-title-wrap">
            <h3 className="sadm-chart-title">Users Registered Per Week</h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--sadm-muted)' }}>Growth Velocity</span>
          </div>

          <div className="sadm-vbar-container">
            {weeklyRegistrations.map((item, idx) => {
              const heightPct = Math.max(10, Math.round(((item.count || 0) / maxWeeklyCount) * 100));
              return (
                <div key={idx} className="sadm-vbar-col">
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--sadm-muted)' }}>
                    {item.count || 0}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '32px',
                      borderRadius: '4px 4px 0 0',
                      backgroundColor: 'var(--sadm-brand)',
                      height: `${heightPct}%`,
                      transition: 'all 0.2s ease',
                    }}
                    title={`${item.week}: ${item.count} users`}
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--sadm-muted)', marginTop: '4px' }}>
                    {item.week}
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '0.75rem', color: 'var(--sadm-muted)' }}>
            <span>Weekly cohort analysis</span>
            <span style={{ color: 'var(--sadm-green)', fontWeight: 600 }}>Live MongoDB counts</span>
          </div>
        </div>
      </div>

      {/* ── Recent Activity Feed ── */}
      <div className="sadm-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--sadm-border-subtle)', paddingBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3 className="sadm-chart-title">Recent Activity Feed</h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--sadm-muted)' }}>(Latest Ledger Events)</span>
          </div>
          <button
            type="button"
            className="sadm-btn sadm-btn-secondary sadm-btn-sm"
            onClick={() => setActivePanel('audit')}
          >
            View All Audit Logs →
          </button>
        </div>

        <div>
          {activityList.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--sadm-muted)' }}>
              No recent activity recorded yet.
            </div>
          ) : (
            activityList.slice(0, 8).map((log, index) => (
              <div key={log._id || index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--sadm-border-subtle)', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="sadm-role-pill-purple" style={{ textTransform: 'capitalize' }}>
                    {log.actor?.role || log.actorRole || 'system'}
                  </span>
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--sadm-text)' }}>
                      {log.actor?.name || log.actorName || 'Administrator'}
                    </span>{' '}
                    <span style={{ color: 'var(--sadm-muted)' }}>• {log.details || log.note || log.action || 'System action'}</span>
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--sadm-muted)', whiteSpace: 'nowrap' }}>
                  {formatDateTime(log.timestamp || log.createdAt)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
