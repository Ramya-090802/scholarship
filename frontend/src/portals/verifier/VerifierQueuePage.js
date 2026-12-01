import React from 'react';
import { Icons } from './VerifierIcons.js';

export default function VerifierQueuePage({
  queue = [],
  loadingQueue = false,
  queueError = '',
  statsPendingCount = 0,
  doneTodayCount = 0,
  weeklyStats = {},
  avgReviewTime = '3.4m',
  startReview = () => {},
  fetchQueueAndStats = () => {},
}) {
  const getUrgencyBadge = (urgency) => {
    switch (urgency) {
      case 'urgent':
        return 'vd-badge-urgent';
      case 'high':
        return 'vd-badge-high';
      default:
        return 'vd-badge-normal';
    }
  };

  return (
    <div>
      <div className="vd-header-banner">
        <div>
          <h1>Verification Queue</h1>
          <p className="vd-header-sub">
            Review applicant documents side-by-side with OCR extractions and render statutory compliance verdicts.
          </p>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="vd-stats-grid">
        <div className="vd-stat-card">
          <div>
            <div className="vd-stat-label">Pending in Queue</div>
            <div className="vd-stat-number">{statsPendingCount || queue.length}</div>
            <div className="vd-stat-sub" style={{ color: 'var(--vd-brand)' }}>Documents awaiting review</div>
          </div>
          <div className="vd-stat-icon-wrap" style={{ background: 'rgba(31, 79, 216, 0.08)', color: 'var(--vd-brand)' }}>
            {Icons.queue}
          </div>
        </div>

        <div className="vd-stat-card">
          <div>
            <div className="vd-stat-label">Reviewed Today</div>
            <div className="vd-stat-number">{doneTodayCount}</div>
            <div className="vd-stat-sub" style={{ color: 'var(--vd-green)' }}>Completed decisions</div>
          </div>
          <div className="vd-stat-icon-wrap" style={{ background: 'var(--vd-green-bg)', color: 'var(--vd-green)' }}>
            {Icons.check}
          </div>
        </div>

        <div className="vd-stat-card">
          <div>
            <div className="vd-stat-label">Weekly Pass Rate</div>
            <div className="vd-stat-number">{weeklyStats.approvalRate || '92%'}</div>
            <div className="vd-stat-sub" style={{ color: 'var(--vd-brand)' }}>Statutory compliance</div>
          </div>
          <div className="vd-stat-icon-wrap" style={{ background: 'rgba(31, 79, 216, 0.08)', color: 'var(--vd-brand)' }}>
            {Icons.mywork}
          </div>
        </div>

        <div className="vd-stat-card">
          <div>
            <div className="vd-stat-label">Avg. Review Time</div>
            <div className="vd-stat-number">{avgReviewTime}</div>
            <div className="vd-stat-sub" style={{ color: 'var(--vd-amber)' }}>Target: under 5 minutes</div>
          </div>
          <div className="vd-stat-icon-wrap" style={{ background: 'var(--vd-amber-bg)', color: 'var(--vd-amber)' }}>
            {Icons.clock}
          </div>
        </div>
      </div>

      {/* Queue Table */}
      <div className="vd-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--vd-border-light)' }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>Verification Work Queue</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--vd-muted)', margin: 0 }}>Claim documents to begin side-by-side OCR review</p>
          </div>
          <button
            type="button"
            className="vd-btn vd-btn-secondary vd-btn-sm"
            onClick={fetchQueueAndStats}
          >
            Refresh Queue
          </button>
        </div>

        {queueError && (
          <div style={{ margin: '16px', padding: '12px', background: 'var(--vd-red-bg)', border: '1px solid var(--vd-red-border)', borderRadius: '8px', color: 'var(--vd-red)', fontSize: '0.8rem' }}>
            {queueError}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: 'var(--vd-bg)', borderBottom: '1px solid var(--vd-border)', fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--vd-muted)' }}>
                <th style={{ padding: '10px 16px' }}>Applicant</th>
                <th style={{ padding: '10px 16px' }}>Document Type</th>
                <th style={{ padding: '10px 16px' }}>Scholarship Program</th>
                <th style={{ padding: '10px 16px' }}>Urgency</th>
                <th style={{ padding: '10px 16px' }}>Waiting Time</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Review Action</th>
              </tr>
            </thead>
            <tbody>
              {loadingQueue ? (
                <tr>
                  <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'var(--vd-muted)' }}>
                    Loading queue records…
                  </td>
                </tr>
              ) : queue.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--vd-muted)' }}>
                    <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🎉</div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--vd-text)' }}>Verification Queue is Clear</div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--vd-muted)', marginTop: '4px' }}>
                      All uploaded student documents have been verified or audited.
                    </p>
                  </td>
                </tr>
              ) : (
                queue.map((app) => (
                  <tr key={app.id} style={{ borderBottom: '1px solid var(--vd-border-light)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--vd-text)' }}>{app.studentName}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 500, color: 'var(--vd-text)' }}>
                      {app.documents?.[0]?.type || 'Income Certificate'}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--vd-muted)', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {app.scholarshipTitle}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          background: app.urgency === 'urgent' ? 'var(--vd-red-bg)' : app.urgency === 'high' ? 'var(--vd-amber-bg)' : 'rgba(31, 79, 216, 0.1)',
                          color: app.urgency === 'urgent' ? 'var(--vd-red)' : app.urgency === 'high' ? 'var(--vd-amber)' : 'var(--vd-brand)',
                        }}
                      >
                        {app.urgency || 'Normal'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--vd-muted)', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                      {app.timeInQueue || '2h 15m'}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <button
                        type="button"
                        className="vd-btn vd-btn-primary vd-btn-sm"
                        onClick={() => startReview(app)}
                      >
                        Claim &amp; Review
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
