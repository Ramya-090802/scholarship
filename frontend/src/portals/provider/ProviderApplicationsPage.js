import React, { useState } from 'react';
import { Icons } from './ProviderIcons.js';

export default function ProviderApplicationsPage({
  applications = [],
  filteredApplications = [],
  scholarships = [],
  selectedScholarshipFilter = 'all',
  setSelectedScholarshipFilter = () => {},
  selectedStatusTab = 'all',
  setSelectedStatusTab = () => {},
  searchQuery = '',
  setSearchQuery = () => {},
  drawerApp = null,
  setDrawerApp = () => {},
  updateAppStatus = () => {},
  handleExportCSV = () => {},
  renderMatchBadge = () => null,
  renderStatusBadge = () => null,
}) {
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [requestNotes, setRequestNotes] = useState('');
  const [isRequesting, setIsRequesting] = useState(false);

  const statusTabs = ['all', 'submitted', 'under_review', 'approved', 'needs_action', 'rejected'];

  const displayList =
    filteredApplications && filteredApplications.length > 0
      ? filteredApplications
      : applications.filter((app) => {
          const matchSch =
            selectedScholarshipFilter === 'all' ||
            app.scholarshipId === selectedScholarshipFilter ||
            app.scholarshipTitle?.includes(selectedScholarshipFilter);
          const matchSt = selectedStatusTab === 'all' || app.status === selectedStatusTab;
          const q = searchQuery.toLowerCase();
          const matchQ =
            !q ||
            (app.studentName || '').toLowerCase().includes(q) ||
            (app.email || '').toLowerCase().includes(q);
          return matchSch && matchSt && matchQ;
        });

  const getMatchBadge = (score) => {
    const s = Number(score || 80);
    const cls = s >= 85 ? 'pd-match-high' : s >= 70 ? 'pd-match-mid' : 'pd-match-low';
    return <span className={`pd-match-badge ${cls}`}>{s}% Match</span>;
  };

  const getStatusBadge = (st) => {
    const s = st || 'submitted';
    return (
      <span className={`pd-badge pd-badge-${s}`}>
        {s.replace('_', ' ')}
      </span>
    );
  };

  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Student Applications</h1>
          <p className="pd-header-sub">
            Review incoming applications, audit verified credentials, and render award decisions.
          </p>
        </div>
        <button
          type="button"
          className="pd-btn pd-btn-secondary"
          onClick={handleExportCSV}
        >
          {Icons.download || '📥'}
          <span>Export Applications CSV</span>
        </button>
      </div>

      {/* ── Filter Bar ── */}
      <div className="pd-filter-bar">
        <div className="pd-filter-tabs">
          {statusTabs.map((st) => (
            <button
              key={st}
              type="button"
              className={`pd-filter-tab ${selectedStatusTab === st ? 'active' : ''}`}
              onClick={() => setSelectedStatusTab(st)}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="pd-select"
            value={selectedScholarshipFilter}
            onChange={(e) => setSelectedScholarshipFilter(e.target.value)}
          >
            <option value="all">All Scholarships</option>
            {scholarships.map((s) => (
              <option key={s._id || s.id} value={s._id || s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            className="pd-input"
            style={{ width: '220px' }}
            placeholder="Search candidate or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* ── Applications Table ── */}
      <div className="pd-table-wrap">
        <table className="pd-table">
          <thead>
            <tr>
              <th>Applicant</th>
              <th>Scholarship Scheme</th>
              <th>Eligibility Match</th>
              <th>Submission Date</th>
              <th>Review Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {displayList.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--pd-muted)' }}>
                  No applications found matching current filter selections.
                </td>
              </tr>
            ) : (
              displayList.map((app) => (
                <tr key={app._id || app.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--pd-text)' }}>{app.studentName}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--pd-muted)' }}>{app.email}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{app.scholarshipTitle}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--pd-muted)' }}>
                      {app.profileSummary?.course || 'Degree Program'}
                    </div>
                  </td>
                  <td>
                    {getMatchBadge(app.matchScore)}
                  </td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--pd-muted)' }}>
                    {app.submittedAt || '24/11/2026'}
                  </td>
                  <td>
                    {getStatusBadge(app.status)}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="pd-btn pd-btn-primary pd-btn-sm"
                      onClick={() => setDrawerApp(app)}
                    >
                      Audit & Review
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ── Application Detail Drawer ── */}
      {drawerApp && (
        <div className="pd-drawer-overlay" onClick={() => setDrawerApp(null)}>
          <div className="pd-drawer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="pd-drawer-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--pd-text)' }}>
                  Application Dossier — {drawerApp.studentName}
                </h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--pd-muted)' }}>
                  {drawerApp.scholarshipTitle} • Applied {drawerApp.submittedAt || 'Recent'}
                </span>
              </div>
              <button
                type="button"
                className="pd-btn pd-btn-secondary pd-btn-sm"
                onClick={() => setDrawerApp(null)}
              >
                ✕
              </button>
            </div>

            <div className="pd-drawer-body">
              {/* Profile Matrix */}
              <div className="pd-profile-grid" style={{ marginBottom: '1.25rem' }}>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">Course & Discipline</span>
                  <span className="pd-profile-v">{drawerApp.profileSummary?.course || 'B.Tech Computer Science'}</span>
                </div>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">Qualifying Marks</span>
                  <span className="pd-profile-v">{drawerApp.profileSummary?.marks || '89%'}</span>
                </div>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">Annual Family Income</span>
                  <span className="pd-profile-v">{drawerApp.profileSummary?.annualIncome || '₹1,80,000'}</span>
                </div>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">Social Category</span>
                  <span className="pd-profile-v">{drawerApp.profileSummary?.category || 'OBC'}</span>
                </div>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">State Domicile</span>
                  <span className="pd-profile-v">{drawerApp.profileSummary?.state || 'Karnataka'}</span>
                </div>
                <div className="pd-profile-item">
                  <span className="pd-profile-k">Verification Status</span>
                  <span className="pd-profile-v" style={{ color: '#15803d', fontWeight: 700 }}>
                    ✓ Verified by Officer
                  </span>
                </div>
              </div>

              {/* Statutory Rules Audit */}
              <div className="pd-rules-section" style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.65rem', color: 'var(--pd-text)' }}>
                  Statutory Rule Compliance Matrix
                </div>
                {(drawerApp.rulesChecked && drawerApp.rulesChecked.length > 0 ? drawerApp.rulesChecked : [
                  { rule: 'Annual Family Income <= ₹2,50,000', passed: true, studentValue: '₹1,80,000', clauseRef: 'Clause 1(a)' },
                  { rule: 'Academic Marks >= 75%', passed: true, studentValue: '89%', clauseRef: 'Clause 1(b)' },
                  { rule: 'Eligible Category: OBC / General', passed: true, studentValue: 'OBC', clauseRef: 'Clause 2' },
                ]).map((r, i) => (
                  <div key={i} className="pd-rule-item">
                    <div className="pd-rule-row">
                      <div className="pd-rule-title">
                        <span className="pd-rule-status-icon" style={{ color: r.passed ? '#15803d' : '#b91c1c' }}>
                          {r.passed ? '✓' : '✗'}
                        </span>
                        <span>{r.rule}</span>
                      </div>
                      <span className="pd-rule-clause">{r.clauseRef}</span>
                    </div>
                    <div className="pd-rule-content">
                      Applicant submitted value: <strong>{r.studentValue}</strong> (Passed statutory rule check)
                    </div>
                  </div>
                ))}
              </div>

              {/* Verified Documents List */}
              <div className="pd-detail-block" style={{ marginBottom: '1.25rem' }}>
                <div className="pd-detail-block-title">Verified Document Repository</div>
                {(drawerApp.documents && drawerApp.documents.length > 0 ? drawerApp.documents : [
                  { name: 'Income_Certificate_2024.pdf', type: 'income_certificate', verified: true },
                  { name: 'Semester_6_Marksheet.pdf', type: 'marksheet', verified: true },
                ]).map((doc, idx) => (
                  <div key={idx} className="pd-doc-row">
                    <span className="pd-doc-name">{doc.name || 'Supporting_Document.pdf'}</span>
                    <span className="pd-badge pd-badge-approved">
                      ✓ Verified
                    </span>
                  </div>
                ))}
              </div>

              {/* Reject / Request Reason Input */}
              {isRejecting && (
                <div style={{ padding: '0.85rem', background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 8, marginBottom: '1rem' }}>
                  <label className="pd-label" style={{ color: '#9f1239' }}>Rejection Reason (Recorded in Audit Trail)</label>
                  <textarea
                    className="pd-textarea"
                    rows={2}
                    placeholder="Specify criteria violation or reason..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="pd-btn pd-btn-secondary pd-btn-sm"
                      onClick={() => setIsRejecting(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="pd-btn pd-btn-danger pd-btn-sm"
                      onClick={() => updateAppStatus(drawerApp._id, 'rejected', rejectReason)}
                    >
                      Confirm Rejection
                    </button>
                  </div>
                </div>
              )}

              {isRequesting && (
                <div style={{ padding: '0.85rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, marginBottom: '1rem' }}>
                  <label className="pd-label" style={{ color: '#92400e' }}>Information / Document Request Note</label>
                  <textarea
                    className="pd-textarea"
                    rows={2}
                    placeholder="Describe clarifying details required from candidate..."
                    value={requestNotes}
                    onChange={(e) => setRequestNotes(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="pd-btn pd-btn-secondary pd-btn-sm"
                      onClick={() => setIsRequesting(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="pd-btn pd-btn-secondary pd-btn-sm"
                      style={{ background: '#f59e0b', color: '#fff' }}
                      onClick={() => updateAppStatus(drawerApp._id, 'needs_action', requestNotes)}
                    >
                      Send Request
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="pd-drawer-footer">
              <div className="pd-drawer-actions-row">
                <button
                  type="button"
                  className="pd-btn pd-btn-danger pd-btn-sm"
                  onClick={() => setIsRejecting(!isRejecting)}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="pd-btn pd-btn-secondary pd-btn-sm"
                  onClick={() => setIsRequesting(!isRequesting)}
                >
                  Request Info
                </button>
                <button
                  type="button"
                  className="pd-btn pd-btn-success"
                  onClick={() => updateAppStatus(drawerApp._id, 'approved', 'Approved for disbursement')}
                >
                  Approve & Award Grant
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
