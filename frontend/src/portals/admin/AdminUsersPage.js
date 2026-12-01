import React, { useState, useMemo } from 'react';
import Icons from './AdminIcons.js';

export default function AdminUsersPage({
  users = [],
  usersLoading = false,
  userSearch: propUserSearch,
  setUserSearch: propSetUserSearch,
  userRoleFilter: propUserRoleFilter,
  setUserRoleFilter: propSetUserRoleFilter,
  userSortField: propUserSortField,
  setUserSortField: propSetUserSortField,
  userSortDir: propUserSortDir,
  setUserSortDir: propSetUserSortDir,
  userPage: propUserPage,
  setUserPage: propSetUserPage,
  profileModalUser: propProfileModalUser,
  setProfileModalUser: propSetProfileModalUser,
  pendingProviders = [],
  handleApproveProvider = () => {},
  handleRejectProvider = () => {},
  handleRoleChange = () => {},
  handleUpdateRole = () => {},
  handleForceLogout = () => {},
  handleResetPassword = () => {},
  formatDate: propFormatDate,
  USERS_PER_PAGE = 8,
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [localRoleFilter, setLocalRoleFilter] = useState('all');
  const [localSortField, setLocalSortField] = useState('name');
  const [localSortAsc, setLocalSortAsc] = useState(true);
  const [localPage, setLocalPage] = useState(1);
  const [localProfileUser, setLocalProfileUser] = useState(null);

  const userSearch = propUserSearch !== undefined ? propUserSearch : localSearch;
  const setUserSearch = propSetUserSearch || setLocalSearch;

  const userRoleFilter = propUserRoleFilter !== undefined ? propUserRoleFilter : localRoleFilter;
  const setUserRoleFilter = propSetUserRoleFilter || setLocalRoleFilter;

  const userSortField = propUserSortField !== undefined ? propUserSortField : localSortField;
  const setUserSortField = propSetUserSortField || setLocalSortField;

  const userSortAsc = propUserSortDir !== undefined ? propUserSortDir === 'asc' : localSortAsc;
  const setUserSortAsc = (val) => {
    if (propSetUserSortDir) {
      propSetUserSortDir(val ? 'asc' : 'desc');
    } else {
      setLocalSortAsc(val);
    }
  };

  const userPage = propUserPage !== undefined ? propUserPage : localPage;
  const setUserPage = propSetUserPage || setLocalPage;

  const profileModalUser = propProfileModalUser !== undefined ? propProfileModalUser : localProfileUser;
  const setProfileModalUser = propSetProfileModalUser || setLocalProfileUser;

  const onUpdateRole = handleRoleChange || handleUpdateRole;

  const formatDate = propFormatDate || ((isoStr) => {
    if (!isoStr) return 'N/A';
    try {
      return new Date(isoStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return isoStr;
    }
  });

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const name = (u.name || '').toLowerCase();
      const email = (u.email || '').toLowerCase();
      const q = userSearch.toLowerCase();
      const matchSearch = !q || name.includes(q) || email.includes(q);
      const matchRole = userRoleFilter === 'all' ? true : u.role === userRoleFilter;
      return matchSearch && matchRole;
    });
  }, [users, userSearch, userRoleFilter]);

  const sortedUsers = useMemo(() => {
    return [...filteredUsers].sort((a, b) => {
      const valA = String(a[userSortField] || '').toLowerCase();
      const valB = String(b[userSortField] || '').toLowerCase();
      return userSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    });
  }, [filteredUsers, userSortField, userSortAsc]);

  const totalUserPages = Math.ceil(sortedUsers.length / USERS_PER_PAGE) || 1;

  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * USERS_PER_PAGE;
    return sortedUsers.slice(start, start + USERS_PER_PAGE);
  }, [sortedUsers, userPage, USERS_PER_PAGE]);

  const handleSortUsers = (field) => {
    if (userSortField === field) {
      setUserSortAsc(!userSortAsc);
    } else {
      setUserSortField(field);
      setUserSortAsc(true);
    }
  };

  return (
    <div>
      {/* ── Pending Providers Approval Banner ── */}
      {pendingProviders && pendingProviders.length > 0 && (
        <div className="sadm-pending-providers-box">
          <div className="sadm-pending-providers-header">
            <div className="sadm-pending-title">
              {Icons.userCheck || '👥'}
              <span>Pending Provider Approvals ({pendingProviders.length})</span>
            </div>
            <span style={{ fontSize: '0.82rem', color: '#b45309', fontWeight: 600 }}>
              Require identity verification before publishing grants
            </span>
          </div>

          <div className="sadm-provider-cards-grid">
            {pendingProviders.map((prov) => (
              <div key={prov._id || prov.id} className="sadm-provider-card">
                <div>
                  <div className="sadm-provider-card-name">{prov.name || prov.organization || 'Organization'}</div>
                  <div className="sadm-provider-card-email">{prov.email}</div>
                  <div className="sadm-provider-card-date">
                    Applied: {formatDate(prov.createdAt || prov.date)} • {prov.state || 'National'}
                  </div>
                </div>
                <div className="sadm-provider-actions">
                  <button
                    type="button"
                    className="sadm-btn sadm-btn-success sadm-btn-sm"
                    onClick={() => handleApproveProvider(prov._id || prov.id)}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                    onClick={() => handleRejectProvider(prov._id || prov.id)}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Search & Filter Toolbar ── */}
      <div className="sadm-toolbar">
        <div className="sadm-search-wrap">
          <span className="sadm-search-icon">{Icons.search || '🔍'}</span>
          <input
            type="text"
            className="sadm-input"
            placeholder="Search by name, email..."
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              setUserPage(1);
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <label style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--sadm-muted)' }}>
            Filter by Role:
          </label>
          <select
            className="sadm-select"
            value={userRoleFilter}
            onChange={(e) => {
              setUserRoleFilter(e.target.value);
              setUserPage(1);
            }}
          >
            <option value="all">All Roles ({users.length})</option>
            <option value="student">Student</option>
            <option value="provider">Provider</option>
            <option value="verifier">Verifier</option>
            <option value="superadmin">Super Admin</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>
      </div>

      {/* ── Sortable Users Table ── */}
      <div className="sadm-table-container">
        <table className="sadm-table">
          <thead>
            <tr>
              <th
                style={{ cursor: 'pointer', userSelect: 'none' }}
                onClick={() => handleSortUsers('name')}
              >
                Name {userSortField === 'name' ? (userSortAsc ? '↑' : '↓') : ''}
              </th>
              <th
                style={{ cursor: 'pointer', userSelect: 'none' }}
                onClick={() => handleSortUsers('email')}
              >
                Email {userSortField === 'email' ? (userSortAsc ? '↑' : '↓') : ''}
              </th>
              <th>Role</th>
              <th
                style={{ cursor: 'pointer', userSelect: 'none' }}
                onClick={() => handleSortUsers('createdAt')}
              >
                Registered Date {userSortField === 'createdAt' ? (userSortAsc ? '↑' : '↓') : ''}
              </th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {usersLoading ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sadm-muted)' }}>
                  Loading platform users…
                </td>
              </tr>
            ) : paginatedUsers.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sadm-muted)' }}>
                  No users found matching current filters.
                </td>
              </tr>
            ) : (
              paginatedUsers.map((u) => {
                const isDeactivated = u.role === 'deactivated' || u.status === 'deactivated';
                return (
                  <tr key={u._id} className={isDeactivated ? 'row-deactivated' : ''}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td style={{ color: 'var(--sadm-muted)' }}>{u.email}</td>
                    <td>
                      <span className={`sadm-badge sadm-badge-${u.role}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>{formatDate(u.createdAt)}</td>
                    <td>
                      <span
                        className={`sadm-badge ${
                          isDeactivated ? 'sadm-badge-deactivated' : 'sadm-badge-active'
                        }`}
                      >
                        {isDeactivated ? 'Inactive' : 'Active'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                        <select
                          className="sadm-select"
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.78rem' }}
                          value={u.role}
                          onChange={(e) => onUpdateRole(u._id, e.target.value)}
                        >
                          <option value="student">Student</option>
                          <option value="provider">Provider</option>
                          <option value="verifier">Verifier</option>
                          <option value="superadmin">Super Admin</option>
                          <option value="deactivated">Deactivated</option>
                        </select>
                        <button
                          type="button"
                          className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                          onClick={() => setProfileModalUser(u)}
                        >
                          View
                        </button>
                      </div>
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
            Showing {filteredUsers.length === 0 ? 0 : (userPage - 1) * USERS_PER_PAGE + 1} to{' '}
            {Math.min(userPage * USERS_PER_PAGE, filteredUsers.length)} of {filteredUsers.length} users
          </div>
          <div className="sadm-pagination-btns">
            <button
              type="button"
              className="sadm-btn sadm-btn-secondary sadm-btn-sm"
              disabled={userPage <= 1}
              onClick={() => setUserPage((p) => Math.max(1, p - 1))}
            >
              ← Previous
            </button>
            <span style={{ padding: '0 0.5rem', fontWeight: 600, fontSize: '0.85rem' }}>
              Page {userPage} of {totalUserPages}
            </span>
            <button
              type="button"
              className="sadm-btn sadm-btn-secondary sadm-btn-sm"
              disabled={userPage >= totalUserPages}
              onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* ── User Profile Dossier Modal ── */}
      {profileModalUser && (
        <div className="sadm-modal-overlay" onClick={() => setProfileModalUser(null)}>
          <div className="sadm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sadm-modal-header">
              <h3 className="sadm-modal-title">User Account Dossier</h3>
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setProfileModalUser(null)}
              >
                ✕
              </button>
            </div>
            <div className="sadm-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Full Legal Name
                  </span>
                  <p style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--sadm-text)', margin: '0.2rem 0' }}>
                    {profileModalUser.name}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Registered Email
                  </span>
                  <p style={{ fontSize: '0.9rem', color: 'var(--sadm-text)', margin: '0.2rem 0' }}>
                    {profileModalUser.email}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Access Role
                  </span>
                  <div style={{ marginTop: '0.2rem' }}>
                    <span className={`sadm-badge sadm-badge-${profileModalUser.role}`}>
                      {profileModalUser.role}
                    </span>
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Registration Date
                  </span>
                  <p style={{ fontSize: '0.9rem', color: 'var(--sadm-text)', margin: '0.2rem 0' }}>
                    {formatDate(profileModalUser.createdAt)}
                  </p>
                </div>
              </div>

              <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                  Platform Account ID
                </span>
                <p style={{ fontFamily: 'monospace', fontSize: '0.84rem', margin: '0.25rem 0 0', color: '#1e293b' }}>
                  {profileModalUser._id}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                  onClick={() => {
                    handleResetPassword(profileModalUser._id);
                    setProfileModalUser(null);
                  }}
                >
                  Send Password Reset
                </button>
                <button
                  type="button"
                  className="sadm-btn sadm-btn-danger sadm-btn-sm"
                  onClick={() => {
                    handleForceLogout(profileModalUser._id);
                    setProfileModalUser(null);
                  }}
                >
                  Force Invalidate Sessions
                </button>
              </div>
            </div>
            <div className="sadm-modal-footer">
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setProfileModalUser(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
