import React from 'react';

export default function ProviderDisbursementPage({
  disbursements = [],
  handleDisburse = () => {},
}) {
  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Grant Disbursement Tracking</h1>
          <p className="pd-header-sub">
            Direct Benefit Transfer (DBT) payment execution tracking for awarded scholars.
          </p>
        </div>
      </div>

      {/* ── Disbursement Table ── */}
      <div className="pd-table-wrap">
        <table className="pd-table">
          <thead>
            <tr>
              <th>Beneficiary Scholar</th>
              <th>Scholarship Program</th>
              <th>Grant Value</th>
              <th>Bank Account</th>
              <th>IFSC Code</th>
              <th>Payment Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {disbursements.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--pd-muted)' }}>
                  No disbursement records available yet.
                </td>
              </tr>
            ) : (
              disbursements.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--pd-text)' }}>{d.studentName}</div>
                  </td>
                  <td style={{ fontWeight: 600 }}>{d.scholarshipTitle}</td>
                  <td style={{ fontWeight: 700, color: '#15803d' }}>{d.amount}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.84rem', color: 'var(--pd-muted)' }}>
                    {d.bankAccount}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.84rem', color: 'var(--pd-muted)' }}>
                    {d.ifsc}
                  </td>
                  <td>
                    <span
                      className={`pd-badge ${
                        d.status === 'paid' || d.status === 'disbursed'
                          ? 'pd-badge-paid'
                          : 'pd-badge-pending'
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {d.status === 'pending' ? (
                      <button
                        type="button"
                        className="pd-btn pd-btn-primary pd-btn-sm"
                        onClick={() => handleDisburse(d.id)}
                      >
                        Release Payment
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#15803d' }}>
                        ✓ Completed
                      </span>
                    )}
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
