import React from 'react';

export default function VerifierHistoryPage({
  reviewedToday = [],
  doneTodayCount = 0,
}) {
  const getDecisionBadge = (decision) => {
    switch (decision) {
      case 'approved':
        return 'vd-badge-approved';
      case 'rejected':
        return 'vd-badge-rejected';
      case 'reupload':
      case 'reupload_requested':
        return 'vd-badge-reupload';
      default:
        return '';
    }
  };

  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="vd-header-banner">
        <div>
          <h1>Reviewed Documents History</h1>
          <p className="vd-header-sub">
            Audit trail of verifications completed by this verification officer today.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#eef2ff', padding: '0.45rem 0.85rem', borderRadius: 8, border: '1px solid #c7d2fe', color: '#3730a3', fontWeight: 700, fontSize: '0.84rem' }}>
          <span>Completed Today:</span>
          <strong>{doneTodayCount}</strong>
        </div>
      </div>

      {/* ── History Table ── */}
      <div className="vd-table-wrap">
        <table className="vd-table">
          <thead>
            <tr>
              <th>Applicant</th>
              <th>Document Type</th>
              <th>Verdict</th>
              <th>Decision Timestamp</th>
              <th>Audit Reason / Note</th>
            </tr>
          </thead>
          <tbody>
            {reviewedToday.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--vd-muted)' }}>
                  No documents audited yet in this session.
                </td>
              </tr>
            ) : (
              reviewedToday.map((r, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 700, color: 'var(--vd-text)' }}>{r.studentName}</td>
                  <td style={{ color: 'var(--vd-muted)', fontWeight: 500 }}>{r.docName}</td>
                  <td>
                    <span className={`vd-badge ${getDecisionBadge(r.decision)}`}>
                      {r.decision}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--vd-muted)', whiteSpace: 'nowrap' }}>
                    {r.timestamp}
                  </td>
                  <td style={{ color: 'var(--vd-text)', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.reason || 'Verified statutory parameters and seals.'}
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
