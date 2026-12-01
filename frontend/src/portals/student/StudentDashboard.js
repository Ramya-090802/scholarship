import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import ProfilePanel from './ProfilePanel.js';
import { Icons, StudentLogo } from './StudentIcons.js';
import StudentOverviewPage from './StudentOverviewPage.js';
import StudentScholarshipsPage from './StudentScholarshipsPage.js';
import StudentApplicationsPage from './StudentApplicationsPage.js';
import StudentDocumentsPage from './StudentDocumentsPage.js';
import StudentNotificationsPage from './StudentNotificationsPage.js';
import StudentAskAIPage from './StudentAskAIPage.js';

export default function StudentDashboard() {
  const [activeNav, setActiveNav] = useState(() => {
    if (typeof window !== 'undefined' && window.location.pathname.includes('/profile')) {
      return 'profile';
    }
    return 'overview';
  });

  const [profileTab, setProfileTab] = useState(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const match = window.location.search.match(/section=([a-z]+)/);
      if (match && ['personal', 'academic', 'financial'].includes(match[1])) {
        return match[1];
      }
    }
    return 'personal';
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dashboardData, setDashboardData] = useState(null);
  const [counters, setCounters] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(null);
  const [studentUser, setStudentUser] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return { name: u.name || 'Student', firstName: (u.name || 'Student').split(' ')[0] };
    } catch {
      return { name: 'Student', firstName: 'Student' };
    }
  });

  const [scholarships, setScholarships] = useState([]);
  const [applications, setApplications] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const loadOverviewData = async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const [dash, count] = await Promise.all([
        api.student.dashboard(),
        api.student.counters().catch(() => null),
      ]);
      setDashboardData(dash);
      if (count) setCounters(count);
      if (dash?.user) setStudentUser(dash.user);
      if (dash?.recommended) {
        setScholarships(
          dash.recommended.map((r) => ({
            _id: r.scholarship.id,
            title: r.scholarship.name,
            provider: r.scholarship.provider_name,
            amount: r.scholarship.amount ? `₹${r.scholarship.amount.toLocaleString('en-IN')}` : '₹50,000/year',
            deadline: r.scholarship.deadline,
            matchScore: r.matchScore,
            status: r.status,
            conditionsMet: r.conditionsMet,
            saved: r.saved,
            applied: r.application !== null,
          }))
        );
      }
      if (dash?.recentNotifications) {
        setNotifications(dash.recentNotifications);
      }
      api.student.applications.list().then((data) => {
        if (data?.applications) setApplications(data.applications);
      }).catch(() => {});
    } catch (err) {
      console.error('Failed to load student dashboard:', err);
      setOverviewError('Unable to load scholarship overview. Please check your connection and retry.');
    } finally {
      setOverviewLoading(false);
    }
  };

  useEffect(() => {
    loadOverviewData();
  }, []);

  const handleNav = (id, section) => {
    if (id === 'profile' && section) {
      setProfileTab(section);
    }
    setActiveNav(id);
    setSidebarOpen(false);
  };

  const unreadCount =
    counters?.unreadNotifications ??
    dashboardData?.stats?.unreadNotifications ??
    notifications.filter((n) => !n.read).length;

  const navItems = [
    { id: 'overview', label: 'Overview', icon: Icons.overview },
    { id: 'profile', label: 'My Profile', icon: Icons.profile },
    { id: 'scholarships', label: 'My Scholarships', icon: Icons.scholarships, badge: scholarships.length },
    { id: 'applications', label: 'Applications', icon: Icons.applications, badge: applications.length },
    { id: 'documents', label: 'Documents', icon: Icons.documents },
    { id: 'notifications', label: 'Notifications', icon: Icons.notifications, badge: unreadCount },
    { id: 'ask', label: 'Ask a Question', icon: Icons.ask },
  ];

  return (
    <div className="dashboard-root">
      {/* ── Sidebar ── */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-logo">
          <StudentLogo />
          <div className="logo-text">
            <span className="logo-name">Scholarship Navigator</span>
            <span className="logo-ai">AI</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'nav-active' : ''}`}
                onClick={() => handleNav(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="nav-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-row">
            <div className="user-avatar">
              {(studentUser.name || 'ST').slice(0, 2).toUpperCase()}
            </div>
            <div className="user-info">
              <span className="user-name">{studentUser.name || 'Student'}</span>
              <span className="user-role-badge">Student</span>
            </div>
          </div>
          <button
            type="button"
            className="signout-btn"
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

      {/* ── Mobile Overlay ── */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Main Content Area ── */}
      <div className="main-wrap">
        <header className="topbar">
          <button
            type="button"
            className="hamburger"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {Icons.menu}
          </button>
          <div className="topbar-logo">
            <StudentLogo />
            <div className="logo-text">
              <span className="logo-name">Scholarship Navigator</span>
              <span className="logo-ai">AI</span>
            </div>
          </div>
        </header>

        <main className="main-content">
          {activeNav === 'overview' && (
            <StudentOverviewPage
              dashboardData={dashboardData}
              loading={overviewLoading}
              error={overviewError}
              onRetry={loadOverviewData}
              onNav={handleNav}
            />
          )}

          {activeNav === 'profile' && (
            <ProfilePanel
              initialTab={profileTab}
              key={profileTab}
              onProfileUpdate={loadOverviewData}
              onNavToDocuments={() => handleNav('documents')}
            />
          )}

          {activeNav === 'scholarships' && (
            <StudentScholarshipsPage
              scholarships={scholarships}
              onApplySuccess={loadOverviewData}
            />
          )}

          {activeNav === 'applications' && (
            <StudentApplicationsPage applications={applications} />
          )}

          {activeNav === 'documents' && <StudentDocumentsPage />}

          {activeNav === 'notifications' && (
            <StudentNotificationsPage
              notifications={notifications}
              onUpdateNotifications={setNotifications}
            />
          )}

          {activeNav === 'ask' && <StudentAskAIPage />}
        </main>
      </div>
    </div>
  );
}
