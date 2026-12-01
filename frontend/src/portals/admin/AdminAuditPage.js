import React from 'react';
import api from '../../api.js';
import { Icons } from './AdminIcons.js';

export default function AdminAuditPage({
  auditLogs = [],
  filteredAuditLogs = [],
  paginatedAuditLogs = [],
  auditPage = 1,
  setAuditPage = () => {},
  totalAuditPages = 1,
  auditActionFilter = 'all',
  setAuditActionFilter = () => {},
  auditRoleFilter = 'all',
  setAuditRoleFilter = () => {},
  auditDateFrom = '',
  setAuditDateFrom = () => {},
  auditDateTo = '',
  setAuditDateTo = () => {},
  handleVerifyAuditChain = () => {},
  auditVerifying = false,
  auditVerifyResult = null,
  formatDateTime = (d) => d || '—',
  AUDIT_PER_PAGE = 10,
}) {
  const handleExportCSV = async () => {
    try {
      const res = await api.admin.exportAudit();
      if (!res.ok) throw new Error('Audit export failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit_logs_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Failed to export audit CSV');
    }
  };

  const displayLogs =
    paginatedAuditLogs && paginatedAuditLogs.length > 0
      ? paginatedAuditLogs
      : auditLogs.slice((auditPage - 1) * AUDIT_PER_PAGE, auditPage * AUDIT_PER_PAGE);

  const totalCount = filteredAuditLogs?.length || auditLogs?.length || 0;
  const totalPages = totalAuditPages || Math.ceil(totalCount / AUDIT_PER_PAGE) || 1;

  return (
    <div>
      {/* ── Filter Controls Card ── */}
      <div className="sadm-card" style={{ padding: '1.1rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Action filter */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                Action Type
              </label>
              <select
                className="sadm-select"
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditActionFilter(e.target.value);
                  setAuditPage(1);
                }}
              >
                <option value="all">All Actions</option>
                <option value="user.role.update">Role Changes</option>
                <option value="document.verify">Document Verifications</option>
                <option value="application.approve">Application Approvals</option>
                <option value="scholarship.">Scholarship Events</option>
                <option value="auth.login">Auth Logins</option>
                <option value="settings.update">System Configuration</option>
              </select>
            </div>

            {/* Role filter */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                Actor Role
              </label>
              <select
                className="sadm-select"
                value={auditRoleFilter}
                onChange={(e) => {
                  setAuditRoleFilter(e.target.value);
                  setAuditPage(1);
                }}
              >
                <option value="all">All Roles</option>
                <option value="superadmin">Super Admin</option>
                <option value="verifier">Verifier</option>
                <option value="provider">Provider</option>
                <option value="student">Student</option>
                <option value="system">AI Engine</option>
              </select>
            </div>

            {/* Date range from */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                From Date
              </label>
              <input
                type="date"
                className="sadm-input"
                style={{ padding: '0.4rem 0.6rem', fontSize: '0.82rem' }}
                value={auditDateFrom}
                onChange={(e) => {
                  setAuditDateFrom(e.target.value);
                  setAuditPage(1);
                }}
              />
            </div>

            {/* Date range to */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                To Date
              </label>
              <input
                type="date"
                className="sadm-input"
                style={{ padding: '0.4rem 0.6rem', fontSize: '0.82rem' }}
                value={auditDateTo}
                onChange={(e) => {
                  setAuditDateTo(e.target.value);
                  setAuditPage(1);
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className="sadm-btn sadm-btn-secondary sadm-btn-sm"
              onClick={handleExportCSV}
            >
              {Icons.download || '📥'}
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="sadm-btn sadm-btn-primary sadm-btn-sm"
              disabled={auditVerifying}
              onClick={handleVerifyAuditChain}
            >
              {Icons.shield || '🛡️'}
              <span>{auditVerifying ? 'Verifying Hashes…' : 'Verify Ledger Cryptography'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Cryptographic Verification Result ── */}
      {auditVerifyResult && (
        <div
          style={{
            background: auditVerifyResult.valid ? '#f0fdf4' : '#fee2e2',
            border: `1.5px solid ${auditVerifyResult.valid ? '#86efac' : '#fca5a5'}`,
            borderRadius: 10,
            padding: '1rem',
            marginBottom: '1.25rem',
            color: auditVerifyResult.valid ? '#166534' : '#991b1b',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span>{auditVerifyResult.valid ? '✓ SHA-256 Hash Chain Intact' : '⚠ Cryptographic Anomaly Detected'}</span>
          </div>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem' }}>
            {auditVerifyResult.valid
              ? `All ${auditVerifyResult.verifiedCount || auditLogs.length} audit blocks sequentially validated. Merkle root integrity verified.`
              : (auditVerifyResult.message || 'Block chain verification failed or contains mismatched signature hashes.')}
          </p>
        </div>
      )}

      {/* ── Audit Logs Table ── */}
      <div className="sadm-table-container">
        <table className="sadm-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Action Executed</th>
              <th>Target Record</th>
              <th>Source IP</th>
              <th>Event Summary</th>
            </tr>
          </thead>
          <tbody>
            {displayLogs.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sadm-muted)' }}>
                  No audit log entries found matching current parameters.
                </td>
              </tr>
            ) : (
              displayLogs.map((log) => {
                const actorRole = log.actor?.role || log.actorRole || 'system';
                const actorName = log.actor?.name || log.actorName || 'System';
                return (
                  <tr key={log._id || log.id}>
                    <td style={{ fontSize: '0.82rem', fontFamily: 'monospace', color: 'var(--sadm-muted)' }}>
                      {formatDateTime(log.timestamp || log.createdAt)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontWeight: 600 }}>{actorName}</span>
                        <span className={`sadm-badge sadm-badge-${actorRole}`}>
                          {actorRole}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="sadm-diff-tag">
                        {log.action}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.82rem', fontFamily: 'monospace', color: 'var(--sadm-muted)' }}>
                      {log.targetType}: {log.targetId ? String(log.targetId).slice(0, 10) : '—'}
                    </td>
                    <td style={{ fontSize: '0.82rem', fontFamily: 'monospace', color: 'var(--sadm-muted)' }}>
                      {log.ip || log.ipAddress || '127.0.0.1'}
                    </td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--sadm-text)' }}>
                      {log.details ? String(log.details) : (log.note || '—')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* ── Table Pagination ── */}
        <div className="sadm-pagination">
          <div>
            Showing {totalCount === 0 ? 0 : (auditPage - 1) * AUDIT_PER_PAGE + 1} to{' '}
            {Math.min(auditPage * AUDIT_PER_PAGE, totalCount)} of {totalCount} records
          </div>
          <div className="sadm-pagination-btns">
            <button
              type="button"
              className="sadm-btn sadm-btn-secondary sadm-btn-sm"
              disabled={auditPage <= 1}
              onClick={() => setAuditPage(Math.max(1, auditPage - 1))}
            >
              ← Previous
            </button>
            <span style={{ padding: '0 0.5rem', fontWeight: 600, fontSize: '0.85rem' }}>
              Page {auditPage} of {totalPages}
            </span>
            <button
              type="button"
              className="sadm-btn sadm-btn-secondary sadm-btn-sm"
              disabled={auditPage >= totalPages}
              onClick={() => setAuditPage(Math.min(totalPages, auditPage + 1))}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
