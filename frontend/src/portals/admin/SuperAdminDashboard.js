import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../api.js';
import { Icons, AdminLogo } from './AdminIcons.js';
import AdminOverviewPage from './AdminOverviewPage.js';
import AdminUsersPage from './AdminUsersPage.js';
import AdminScholarshipsPage from './AdminScholarshipsPage.js';
import AdminAuditPage from './AdminAuditPage.js';
import AdminAnalyticsPage from './AdminAnalyticsPage.js';
import AdminSettingsPage from './AdminSettingsPage.js';
import AdminAccessRequestsPage from './AdminAccessRequestsPage.js';

// Pure API fetch helper routed through centralized api client
const apiFetch = (path, options = {}) => api(path, options);

const apiPost = (path, body) => apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
const apiPatch = (path, body) => apiFetch(path, { method: 'PATCH', body: JSON.stringify(body) });

export default function SuperAdminDashboard() {
  const [activePanel, setActivePanel] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Stats state
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeScholarships: 0,
    pendingVerifications: 0,
    systemIntegrity: 100,
    totalApplications: 0,
    approvalRate: 0,
    rejectionRate: 0,
    avgProcessingDays: 3.2,
    ocrAccuracy: 98.4,
    profileDropOff: 12.3,
    registrationTrend: [],
    activityFeed: [],
    topStates: [],
    educationLevels: [],
    courseBreakdown: [],
  });

  // Users state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userSortField, setUserSortField] = useState('createdAt');
  const [userSortDir, setUserSortDir] = useState('desc');
  const [userPage, setUserPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [profileModalUser, setProfileModalUser] = useState(null);
  const USERS_PER_PAGE = 8;

  // Pending Providers
  const [pendingProviders, setPendingProviders] = useState([]);

  // Scholarships state
  const [scholarships, setScholarships] = useState([]);
  const [scholarshipSearch, setScholarshipSearch] = useState('');
  const [scholarshipStatusFilter, setScholarshipStatusFilter] = useState('all');

  // Audit state
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditRoleFilter, setAuditRoleFilter] = useState('all');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [auditVerifying, setAuditVerifying] = useState(false);
  const [auditVerifyResult, setAuditVerifyResult] = useState(null);
  const AUDIT_PER_PAGE = 10;

  // Settings state
  const [settings, setSettings] = useState({
    platformName: 'Scholarship Navigator AI',
    maintenanceMode: false,
    maxUploadSizeMB: 15,
    emailNotifications: true,
    require2FAForStaff: true,
  });

  // Access Requests state
  const [accessRequests, setAccessRequests] = useState([]);
  const [requestFilterStatus, setRequestFilterStatus] = useState('all');
  const [requestFilterRole, setRequestFilterRole] = useState('all');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('approved');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);

  // Step-Up Authentication Modal State
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [stepUpError, setStepUpError] = useState('');
  const [stepUpLoading, setStepUpLoading] = useState(false);
  const [stepUpPendingAction, setStepUpPendingAction] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ── Load Real Data on Mount ──
  const refreshData = async () => {
    try {
      const statsRes = await api.admin.stats().catch(() => null);
      const statsData = statsRes?.stats || statsRes;
      if (statsData) {
        setStats((prev) => ({
          ...prev,
          totalUsers: statsData.totalUsers ?? prev.totalUsers,
          totalScholarships: statsData.totalScholarships ?? prev.totalScholarships,
          activeScholarships: statsData.activeScholarships ?? statsData.totalScholarships ?? prev.activeScholarships,
          pendingVerifications: statsData.pendingVerifications ?? prev.pendingVerifications,
          systemIntegrity: statsData.systemIntegrity ?? 100,
          totalApplications: statsData.totalApplications ?? prev.totalApplications,
          approvalRate: statsData.approvalRate ?? prev.approvalRate,
          rejectionRate: statsData.rejectionRate ?? prev.rejectionRate,
          avgProcessingDays: statsData.avgProcessingDays ?? prev.avgProcessingDays,
          ocrAccuracy: statsData.ocrAccuracy ?? prev.ocrAccuracy,
          profileDropOff: statsData.profileDropOff ?? prev.profileDropOff,
          applicationsThisMonth: statsData.applicationsThisMonth ?? statsData.totalApplications ?? 0,
          applicationsByStatus: statsData.applicationsByStatus || statsData.applications?.byStatus,
          weeklyRegistrations: statsData.weeklyRegistrations || statsData.registrationTrend || [],
          registrationTrend: statsData.weeklyRegistrations || statsData.registrationTrend || [],
          topStates: statsData.topStates || [],
          educationLevels: statsData.educationLevels || [],
          activityFeed: statsData.activityFeed || [],
          pendingAccessRequests: statsData.pendingAccessRequests ?? 0,
        }));
      }

      const usersRes = await api.admin.users().catch(() => null);
      const userList = usersRes?.users || usersRes?.items || (Array.isArray(usersRes) ? usersRes : null);
      if (userList) {
        setUsers(userList);
      }

      const schRes = await api.admin.scholarships().catch(() => null);
      const schList = schRes?.scholarships || schRes?.items || (Array.isArray(schRes) ? schRes : null);
      if (schList) {
        setScholarships(
          schList.map((s) => ({
            _id: s._id || s.id,
            id: s._id || s.id,
            title: s.title,
            provider: s.provider || 'Verified Organization',
            applicants: s.applicants || s.applicationsCount || 0,
            deadline: s.deadline ? String(s.deadline).split('T')[0] : 'Open',
            status: s.status || 'published',
            isActive: s.status === 'published' || s.status === 'active' || s.isActive === true,
            amount: typeof s.amount === 'number' ? `₹${s.amount.toLocaleString('en-IN')}` : (s.amount || 'Variable Grant'),
            lastVerifiedAt: s.updatedAt ? String(s.updatedAt).split('T')[0] : 'Recent',
            rules: s.rules || null,
          }))
        );
      }

      const provRes = await api.admin.providers().catch(() => null);
      const provList = provRes?.pending || provRes?.providers || provRes?.items || (Array.isArray(provRes) ? provRes : null);
      if (provList) {
        setPendingProviders(
          provList
            .filter((p) => p.verified !== true)
            .map((p) => ({
              id: p._id || p.id,
              _id: p._id || p.id,
              name: p.organization || p.name || 'Organization',
              organization: p.organization || p.name || 'Organization',
              type: p.type || 'Non-Profit Foundation',
              email: p.contactEmail || p.email || '',
              phone: p.contactPhone || p.phone || '',
              date: p.createdAt ? String(p.createdAt).split('T')[0] : 'Recent',
              state: p.state || 'National',
              docs: p.registrationNumber ? `Reg #${p.registrationNumber}` : '1 Document Attached',
            }))
        );
      }

      const auditRes = await api.admin.audit().catch(() => null);
      const logList = auditRes?.logs || auditRes?.items || (Array.isArray(auditRes) ? auditRes : null);
      if (logList) {
        setAuditLogs(
          logList.map((l) => ({
            _id: l._id || l.id,
            id: l._id || l.id,
            sequence: l.sequence,
            hash: l.hash,
            prevHash: l.prevHash,
            timestamp: l.timestamp || l.createdAt,
            createdAt: l.createdAt || l.timestamp,
            actor: {
              name: l.actor?.name || l.actorId?.name || l.actorName || 'System Actor',
              role: l.actor?.role || l.actorId?.role || l.actorRole || 'system',
              email: l.actor?.email || l.actorId?.email || '',
            },
            action: l.action,
            targetType: l.targetType || 'Record',
            targetId: l.targetId || '—',
            ip: l.ip || l.ipAddress || '127.0.0.1',
            details: l.details ? (typeof l.details === 'object' ? JSON.stringify(l.details).slice(0, 80) : String(l.details)) : (l.note || '—'),
          }))
        );
      }

      const accessRes = await api.admin.accessRequests().catch(() => null);
      const reqList = accessRes?.requests || accessRes?.items || (Array.isArray(accessRes) ? accessRes : null);
      if (reqList) {
        setAccessRequests(reqList);
      }

      const setRes = await api.admin.settings().catch(() => null);
      const setData = setRes?.settings || setRes;
      if (setData && typeof setData === 'object') {
        setSettings((prev) => ({ ...prev, ...setData }));
      }
    } catch (err) {
      console.warn('Dashboard data refresh warn:', err);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const loadAccessRequests = async () => {
    try {
      const res = await api.admin.accessRequests();
      const reqList = res?.requests || res?.items || (Array.isArray(res) ? res : []);
      if (reqList) setAccessRequests(reqList);
      showToast('Workspace access requests updated.');
    } catch {
      showToast('Failed to refresh access requests.');
    }
  };

  // ── Handlers ──
  const handleApproveProvider = async (id) => {
    try {
      await api.admin.verifyProvider(id, true, 'Approved by Super Admin');
      setPendingProviders((prev) => prev.filter((p) => p.id !== id && p._id !== id));
      showToast('Provider organization verified and approved!');
      refreshData();
    } catch (err) {
      showToast(err.message || 'Verification failed');
    }
  };

  const handleRejectProvider = async (id) => {
    try {
      await api.admin.verifyProvider(id, false, 'Declined by Super Admin');
      setPendingProviders((prev) => prev.filter((p) => p.id !== id && p._id !== id));
      showToast('Provider application declined.');
      refreshData();
    } catch (err) {
      showToast(err.message || 'Action failed');
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.admin.updateRole(userId, newRole);
      setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, role: newRole } : u)));
      showToast(`User role updated to ${newRole}`);
    } catch (err) {
      showToast(err.message || 'Failed to update role');
    }
  };

  const handleForceLogout = async (userId) => {
    try {
      await api.admin.forceLogout(userId);
      showToast('User sessions invalidated.');
    } catch (err) {
      showToast(err.message || 'Logout trigger failed');
    }
  };

  const handleResetPassword = async (userId) => {
    try {
      await api.admin.resetPassword(userId);
      showToast('Password reset link dispatched to user email.');
    } catch (err) {
      showToast(err.message || 'Reset dispatch failed');
    }
  };

  const handleApproveScholarship = async (id) => {
    try {
      await api.admin.reviewScholarship(id, 'approved', 'Approved by Super Admin');
      setScholarships((prev) =>
        prev.map((s) => (s._id === id ? { ...s, status: 'active' } : s))
      );
      showToast('Scholarship published to active catalog!');
    } catch (err) {
      showToast(err.message || 'Approval failed');
    }
  };

  const handleRejectScholarship = async (id) => {
    try {
      await api.admin.reviewScholarship(id, 'rejected', 'Declined by Super Admin');
      setScholarships((prev) =>
        prev.map((s) => (s._id === id ? { ...s, status: 'inactive' } : s))
      );
      showToast('Scholarship marked inactive.');
    } catch (err) {
      showToast(err.message || 'Rejection failed');
    }
  };

  const handleDeleteScholarship = async (id) => {
    if (!window.confirm('Are you sure you want to delete this scholarship?')) return;
    try {
      await api.admin.deleteScholarship(id);
      setScholarships((prev) => prev.filter((s) => s._id !== id && s.id !== id));
      showToast('Scholarship deleted successfully.');
    } catch (err) {
      showToast(err.message || 'Deletion failed');
    }
  };

  const handleVerifyAuditChain = async () => {
    setAuditVerifying(true);
    setAuditVerifyResult(null);
    try {
      const res = await api.admin.auditVerify();
      setAuditVerifyResult(res);
      showToast('Ledger cryptographic verification complete.');
    } catch (err) {
      setAuditVerifyResult({ valid: false, message: err.message || 'Verification error' });
    } finally {
      setAuditVerifying(false);
    }
  };

  const handleReviewAccess = async () => {
    if (!reviewTarget) return;
    setReviewLoading(true);
    try {
      await api.admin.reviewAccessRequest(reviewTarget._id, reviewDecision, reviewNote);
      showToast(`Request ${reviewDecision} successfully!`);
      setAccessRequests((prev) =>
        prev.map((r) =>
          r._id === reviewTarget._id ? { ...r, status: reviewDecision, reviewNote } : r
        )
      );
      setReviewTarget(null);
    } catch (err) {
      showToast(err.message || 'Failed to review request');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleStepUpSubmit = async (e) => {
    e.preventDefault();
    setStepUpLoading(true);
    setStepUpError('');
    try {
      await api.admin.stepUp(stepUpPassword);
      setStepUpOpen(false);
      setStepUpPassword('');
      if (stepUpPendingAction) {
        stepUpPendingAction();
        setStepUpPendingAction(null);
      }
    } catch (err) {
      setStepUpError(err.message || 'Incorrect password.');
    } finally {
      setStepUpLoading(false);
    }
  };

  // ── Filters & Pagination ──
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        !userSearch ||
        u.name?.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.email?.toLowerCase().includes(userSearch.toLowerCase());
      const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, userSearch, userRoleFilter]);

  const totalUserPages = Math.ceil(filteredUsers.length / USERS_PER_PAGE) || 1;
  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * USERS_PER_PAGE;
    return filteredUsers.slice(start, start + USERS_PER_PAGE);
  }, [filteredUsers, userPage]);

  const filteredScholarships = useMemo(() => {
    return scholarships.filter((s) => {
      const matchesSearch =
        !scholarshipSearch ||
        s.title?.toLowerCase().includes(scholarshipSearch.toLowerCase()) ||
        s.provider?.toLowerCase().includes(scholarshipSearch.toLowerCase());
      const matchesStatus =
        scholarshipStatusFilter === 'all' || s.status === scholarshipStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [scholarships, scholarshipSearch, scholarshipStatusFilter]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      const act = l.action || '';
      const matchesAction = auditActionFilter === 'all' || act.includes(auditActionFilter) || act.startsWith(auditActionFilter);
      const matchesRole = auditRoleFilter === 'all' || (l.actor?.role || l.actorRole) === auditRoleFilter;
      const logDate = l.timestamp ? String(l.timestamp).split('T')[0] : '';
      const matchesFrom = !auditDateFrom || logDate >= auditDateFrom;
      const matchesTo = !auditDateTo || logDate <= auditDateTo;
      return matchesAction && matchesRole && matchesFrom && matchesTo;
    });
  }, [auditLogs, auditActionFilter, auditRoleFilter, auditDateFrom, auditDateTo]);

  const totalAuditPages = Math.ceil(filteredAuditLogs.length / AUDIT_PER_PAGE) || 1;
  const paginatedAuditLogs = useMemo(() => {
    const start = (auditPage - 1) * AUDIT_PER_PAGE;
    return filteredAuditLogs.slice(start, start + AUDIT_PER_PAGE);
  }, [filteredAuditLogs, auditPage]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: Icons.overview },
    { id: 'users', label: 'Users & Roles', icon: Icons.users, badge: users.length },
    { id: 'scholarships', label: 'Scholarship Catalog', icon: Icons.scholarships, badge: scholarships.length },
    { id: 'audit', label: 'Tamper-Evident Audit', icon: Icons.audit },
    { id: 'analytics', label: 'Analytics', icon: Icons.analytics },
    { id: 'settings', label: 'Platform Settings', icon: Icons.settings },
    { id: 'requests', label: 'Access Requests', icon: Icons.requests, badge: accessRequests.filter((r) => r.status === 'pending').length },
  ];

  return (
    <div className="sadm-layout">
      {/* ── Left Sidebar (240px Fixed) ── */}
      <aside className={`sadm-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sadm-sidebar-header">
          <div className="sadm-brand-box">
            <AdminLogo />
            <div>
              <span className="sadm-brand-title">SuperAdmin</span>
              <span className="sadm-brand-sub">Operational Control</span>
            </div>
          </div>
          <button
            type="button"
            className="sadm-close-mobile-btn"
            onClick={() => setMobileMenuOpen(false)}
          >
            ✕
          </button>
        </div>

        <nav className="sadm-sidebar-nav">
          {navItems.map((item) => {
            const isActive = activePanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sadm-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setActivePanel(item.id);
                  setMobileMenuOpen(false);
                }}
              >
                <span className="sadm-nav-icon">{item.icon}</span>
                <span className="sadm-nav-label">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="sadm-nav-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sadm-sidebar-footer">
          <div className="sadm-admin-profile">
            <div className="sadm-admin-avatar">SA</div>
            <div className="sadm-admin-details">
              <div className="sadm-admin-name">Super Admin</div>
              <span className="sadm-role-pill-purple">SuperAdmin</span>
            </div>
          </div>
          <button
            type="button"
            className="sadm-signout-btn"
            onClick={() => {
              localStorage.removeItem('token');
              localStorage.removeItem('user');
              window.location.href = '/auth';
            }}
          >
            {Icons.signout}
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <div className="sadm-main">
        {/* Topbar */}
        <header className="sadm-topbar">
          <div className="sadm-topbar-left">
            <button
              type="button"
              className="sadm-hamburger-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {Icons.menu}
            </button>
            <div className="sadm-page-title-wrap">
              <h1>
                {navItems.find((n) => n.id === activePanel)?.label}
              </h1>
              <span className="sadm-page-subtitle">
                {activePanel === 'overview' && 'Platform vital metrics, system integrity and recent audit trail.'}
                {activePanel === 'users' && 'Manage all registered platform accounts, RBAC permissions, and provider approvals.'}
                {activePanel === 'scholarships' && 'Catalog governance, bulk ingestion pipeline, and official rule criteria.'}
                {activePanel === 'audit' && 'Cryptographically linked immutable activity log with SHA-256 verification.'}
                {activePanel === 'analytics' && 'Application flow velocity, regional coverage, and program performance.'}
                {activePanel === 'settings' && 'Global platform settings, maintenance locks, and notification thresholds.'}
                {activePanel === 'requests' && 'Institutional access requests pending Super Administrator review.'}
              </span>
            </div>
          </div>

          <div className="sadm-topbar-right">
            <div className="sadm-sync-badge">
              <span className="sadm-pulse-dot" />
              <span>Real-Time Sync Active</span>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="sadm-content">

          {/* Active Panel Component */}
          {activePanel === 'overview' && (
            <AdminOverviewPage
              stats={stats}
              auditLogs={auditLogs}
              setActivePanel={setActivePanel}
              pendingVerifications={stats.pendingVerifications}
              formatDate={formatDate}
            />
          )}

          {activePanel === 'users' && (
            <AdminUsersPage
              users={users}
              userSearch={userSearch}
              setUserSearch={setUserSearch}
              userRoleFilter={userRoleFilter}
              setUserRoleFilter={setUserRoleFilter}
              userSortField={userSortField}
              setUserSortField={setUserSortField}
              userSortDir={userSortDir}
              setUserSortDir={setUserSortDir}
              filteredUsers={filteredUsers}
              paginatedUsers={paginatedUsers}
              userPage={userPage}
              setUserPage={setUserPage}
              totalUserPages={totalUserPages}
              selectedUserIds={selectedUserIds}
              setSelectedUserIds={setSelectedUserIds}
              profileModalUser={profileModalUser}
              setProfileModalUser={setProfileModalUser}
              pendingProviders={pendingProviders}
              handleApproveProvider={handleApproveProvider}
              handleRejectProvider={handleRejectProvider}
              handleRoleChange={handleRoleChange}
              handleForceLogout={handleForceLogout}
              handleResetPassword={handleResetPassword}
              formatDate={formatDate}
              USERS_PER_PAGE={USERS_PER_PAGE}
            />
          )}

          {activePanel === 'scholarships' && (
            <AdminScholarshipsPage
              scholarships={scholarships}
              scholarshipSearch={scholarshipSearch}
              setScholarshipSearch={setScholarshipSearch}
              scholarshipStatusFilter={scholarshipStatusFilter}
              setScholarshipStatusFilter={setScholarshipStatusFilter}
              filteredScholarships={filteredScholarships}
              formatDate={formatDate}
              handleApproveScholarship={handleApproveScholarship}
              handleRejectScholarship={handleRejectScholarship}
              handleDeleteScholarship={handleDeleteScholarship}
              showToast={showToast}
              refreshData={refreshData}
            />
          )}

          {activePanel === 'audit' && (
            <AdminAuditPage
              auditLogs={auditLogs}
              filteredAuditLogs={filteredAuditLogs}
              paginatedAuditLogs={paginatedAuditLogs}
              auditPage={auditPage}
              setAuditPage={setAuditPage}
              totalAuditPages={totalAuditPages}
              auditActionFilter={auditActionFilter}
              setAuditActionFilter={setAuditActionFilter}
              auditRoleFilter={auditRoleFilter}
              setAuditRoleFilter={setAuditRoleFilter}
              auditDateFrom={auditDateFrom}
              setAuditDateFrom={setAuditDateFrom}
              auditDateTo={auditDateTo}
              setAuditDateTo={setAuditDateTo}
              handleVerifyAuditChain={handleVerifyAuditChain}
              auditVerifying={auditVerifying}
              auditVerifyResult={auditVerifyResult}
              formatDateTime={formatDateTime}
              AUDIT_PER_PAGE={AUDIT_PER_PAGE}
            />
          )}

          {activePanel === 'analytics' && <AdminAnalyticsPage stats={stats} />}

          {activePanel === 'settings' && (
            <AdminSettingsPage
              settings={settings}
              setSettings={setSettings}
              apiPost={apiPost}
              showToast={showToast}
            />
          )}

          {activePanel === 'requests' && (
            <AdminAccessRequestsPage
              accessRequests={accessRequests}
              requestFilterStatus={requestFilterStatus}
              setRequestFilterStatus={setRequestFilterStatus}
              requestFilterRole={requestFilterRole}
              setRequestFilterRole={setRequestFilterRole}
              loadAccessRequests={loadAccessRequests}
              setReviewTarget={setReviewTarget}
              setReviewDecision={setReviewDecision}
              setReviewNote={setReviewNote}
              reviewTarget={reviewTarget}
              reviewDecision={reviewDecision}
              reviewNote={reviewNote}
              reviewLoading={reviewLoading}
              handleReviewAccess={handleReviewAccess}
              formatDate={formatDate}
            />
          )}
        </main>
      </div>

      {/* ── Step-Up Password Authentication Modal ── */}
      {stepUpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 font-bold text-base border-b border-slate-100 pb-3">
              <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>Step-Up Authentication Required</span>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              This is a sensitive administrative action. Please re-enter your administrator password to proceed. This authorization remains valid for 5 minutes.
            </p>

            {stepUpError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
                {stepUpError}
              </div>
            )}

            <form onSubmit={handleStepUpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Password
                </label>
                <input
                  type="password"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  placeholder="Enter your current password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition"
                  onClick={() => {
                    setStepUpOpen(false);
                    setStepUpPendingAction(null);
                    setStepUpPassword('');
                    setStepUpError('');
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition disabled:opacity-50"
                  disabled={stepUpLoading || !stepUpPassword}
                >
                  {stepUpLoading ? 'Verifying…' : 'Authenticate & Proceed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Floating Toast Notification ── */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold animate-in slide-in-from-bottom-5 duration-200">
          <span className="text-amber-400">{Icons.bell}</span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
