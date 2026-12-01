import React, { useState } from 'react';
import { Icons } from './AdminIcons.js';
import api from '../../api.js';

export default function AdminAccessRequestsPage({
  accessRequests = [],
  requestFilterStatus: propStatus,
  setRequestFilterStatus: propSetStatus,
  requestFilterRole: propRole,
  setRequestFilterRole: propSetRole,
  loadAccessRequests = () => {},
  formatDate = (d) => d || '—',
  showToast = () => {},
  refreshData = () => {},
}) {
  const [localStatus, setLocalStatus] = useState('all');
  const [localRole, setLocalRole] = useState('all');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('approved');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);

  const requestFilterStatus = propStatus !== undefined ? propStatus : localStatus;
  const setRequestFilterStatus = propSetStatus || setLocalStatus;

  const requestFilterRole = propRole !== undefined ? propRole : localRole;
  const setRequestFilterRole = propSetRole || setLocalRole;

  const filtered = accessRequests
    .filter((r) => requestFilterStatus === 'all' || r.status === requestFilterStatus)
    .filter((r) => requestFilterRole === 'all' || r.role === requestFilterRole);

  const handleReviewAccess = async () => {
    if (!reviewTarget) return;
    setReviewLoading(true);
    try {
      await api.admin.reviewAccessRequest(reviewTarget._id, reviewDecision, reviewNote);
      showToast(`Request ${reviewDecision} successfully.`);
      setReviewTarget(null);
      setReviewNote('');
      if (loadAccessRequests) loadAccessRequests();
      if (refreshData) refreshData();
    } catch (err) {
      showToast(err.message || 'Review action failed');
    } finally {
      setReviewLoading(false);
    }
  };

  return (
    <div>
      {/* ── Filter Toolbar ── */}
      <div className="sadm-toolbar">
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="sadm-select"
            value={requestFilterStatus}
            onChange={(e) => setRequestFilterStatus(e.target.value)}
          >
            <option value="all">All Statuses ({accessRequests.length})</option>
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            className="sadm-select"
            value={requestFilterRole}
            onChange={(e) => setRequestFilterRole(e.target.value)}
          >
            <option value="all">All Roles</option>
            <option value="provider">Scholarship Provider</option>
            <option value="verifier">Verifier Officer</option>
          </select>
        </div>

        <button
          type="button"
          className="sadm-btn sadm-btn-secondary sadm-btn-sm"
          onClick={loadAccessRequests}
        >
          {Icons.refresh || '🔄'}
          <span>Refresh List</span>
        </button>
      </div>

      {/* ── Access Requests Table ── */}
      <div className="sadm-table-container">
        <table className="sadm-table">
          <thead>
            <tr>
              <th>Applicant</th>
              <th>Organization</th>
              <th>Requested Role</th>
              <th>Reason / Purpose</th>
              <th>Submitted</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sadm-muted)' }}>
                  No access requests found matching current filter.
                </td>
              </tr>
            ) : (
              filtered.map((req) => {
                const isPending = req.status === 'pending';
                return (
                  <tr key={req._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{req.name || req.userId?.name || 'Applicant'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--sadm-muted)' }}>
                        {req.email || req.userId?.email || '—'}
                      </div>
                    </td>
                    <td style={{ color: 'var(--sadm-text)' }}>
                      {req.organization || req.organizationName || 'Independent'}
                    </td>
                    <td>
                      <span className={`sadm-badge sadm-badge-${req.role}`}>
                        {req.role}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--sadm-muted)', maxWidth: '240px' }}>
                      <span title={req.reason || req.message || '—'} style={{ overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', whiteSpace: 'nowrap' }}>
                        {req.reason || req.message || '—'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--sadm-muted)' }}>
                      {formatDate(req.createdAt)}
                    </td>
                    <td>
                      <span
                        className={`sadm-badge ${
                          req.status === 'approved'
                            ? 'sadm-badge-active'
                            : req.status === 'rejected'
                            ? 'sadm-badge-inactive'
                            : 'sadm-badge-pending'
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {isPending ? (
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="sadm-btn sadm-btn-success sadm-btn-sm"
                            onClick={() => {
                              setReviewTarget(req);
                              setReviewDecision('approved');
                            }}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="sadm-btn sadm-btn-danger sadm-btn-sm"
                            onClick={() => {
                              setReviewTarget(req);
                              setReviewDecision('rejected');
                            }}
                          >
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--sadm-muted)', fontWeight: 600 }}>
                          Completed
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Review Decision Modal ── */}
      {reviewTarget && (
        <div className="sadm-modal-overlay" onClick={() => setReviewTarget(null)}>
          <div className="sadm-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="sadm-modal-header">
              <h3 className="sadm-modal-title">
                {reviewDecision === 'approved' ? 'Confirm Request Approval' : 'Decline Access Request'}
              </h3>
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setReviewTarget(null)}
              >
                ✕
              </button>
            </div>
            <div className="sadm-modal-body">
              <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: 'var(--sadm-text)' }}>
                You are about to <strong>{reviewDecision}</strong> institutional access for{' '}
                <strong>{reviewTarget.name || reviewTarget.userId?.name}</strong> (
                {reviewTarget.organization || 'Organization'}).
              </p>

              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                Audit Note / Reason
              </label>
              <textarea
                className="sadm-input"
                rows={3}
                style={{ width: '100%', resize: 'vertical' }}
                placeholder="Optional explanation recorded in audit log..."
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </div>
            <div className="sadm-modal-footer">
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setReviewTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`sadm-btn sadm-btn-sm ${
                  reviewDecision === 'approved' ? 'sadm-btn-success' : 'sadm-btn-danger'
                }`}
                disabled={reviewLoading}
                onClick={handleReviewAccess}
              >
                {reviewLoading ? 'Processing…' : `Confirm ${reviewDecision === 'approved' ? 'Approval' : 'Rejection'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
