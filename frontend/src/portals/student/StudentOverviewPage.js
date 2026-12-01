import React from 'react';
import { Icons } from './StudentIcons.js';

function daysUntil(dateStr) {
  if (!dateStr) return 0;
  const diff = new Date(dateStr) - new Date();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatAmount(amount, period) {
  if (amount === undefined || amount === null) return '₹50,000/year';
  const num = typeof amount === 'number' ? `₹${amount.toLocaleString('en-IN')}` : String(amount);
  if (!period || period === 'one_time') return num;
  return `${num}/${period}`;
}

function DecisionBadge({ status }) {
  if (status === 'eligible') {
    return <span className="match-badge badge-green">Eligible</span>;
  }
  if (status === 'almost_eligible') {
    return <span className="match-badge badge-amber">Almost eligible</span>;
  }
  if (status === 'incomplete') {
    return <span className="match-badge badge-blue">Complete profile</span>;
  }
  return <span className="match-badge badge-gray">{status || 'Reviewing'}</span>;
}

export default function StudentOverviewPage({
  dashboardData = {},
  loading = false,
  error = '',
  onRetry = () => {},
  onNav = () => {},
}) {
  if (loading) {
    return (
      <div className="panel" aria-busy="true" aria-label="Loading overview">
        <div style={{ height: '32px', width: '280px', background: '#e2e8f0', borderRadius: '6px', marginBottom: '8px' }} />
        <div style={{ height: '18px', width: '320px', background: '#e2e8f0', borderRadius: '4px', marginBottom: '24px' }} />

        {/* Profile Card Skeleton */}
        <div className="card profile-card" style={{ opacity: 0.7 }}>
          <div style={{ height: '20px', width: '160px', background: '#e2e8f0', borderRadius: '4px', marginBottom: '12px' }} />
          <div style={{ height: '10px', width: '100%', background: '#e2e8f0', borderRadius: '6px', marginBottom: '16px' }} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <div style={{ height: '24px', width: '90px', background: '#e2e8f0', borderRadius: '12px' }} />
            <div style={{ height: '24px', width: '110px', background: '#e2e8f0', borderRadius: '12px' }} />
          </div>
        </div>

        {/* Stats Skeleton */}
        <div className="stats-row" style={{ opacity: 0.7 }}>
          <div className="stat-card" style={{ height: '100px', background: '#f8fafc' }} />
          <div className="stat-card" style={{ height: '100px', background: '#f8fafc' }} />
          <div className="stat-card" style={{ height: '100px', background: '#f8fafc' }} />
        </div>

        {/* Grid Skeleton */}
        <div style={{ height: '24px', width: '200px', background: '#e2e8f0', borderRadius: '4px', margin: '24px 0 16px' }} />
        <div className="scholarship-grid" style={{ opacity: 0.7 }}>
          <div className="scholarship-card" style={{ height: '160px', background: '#f8fafc' }} />
          <div className="scholarship-card" style={{ height: '160px', background: '#f8fafc' }} />
          <div className="scholarship-card" style={{ height: '160px', background: '#f8fafc' }} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel">
        <div className="card" style={{ padding: '40px 20px', textAlign: 'center' }}>
          <p style={{ color: '#dc2626', fontWeight: 600, fontSize: '1rem', marginBottom: '16px' }}>
            {error}
          </p>
          <button className="btn btn-primary btn-sm" onClick={onRetry}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const user = dashboardData?.user || {};
  const profile = dashboardData?.profile || {};
  const stats = dashboardData?.stats || {};
  const recommended = dashboardData?.recommended || [];
  const upcoming = dashboardData?.upcomingDeadlines || [];

  const greeting = getGreeting();
  const displayName = user.firstName || (user.name || 'Student').split(' ')[0];
  const completionPct = profile.completion ?? profile.completionPercentage ?? profile.profileCompletion ?? dashboardData?.profileStats?.percentage ?? 0;
  const missingItems = profile.missing || dashboardData?.profileStats?.missing || [];
  const hasDocs = missingItems.some((m) => m.type === 'document');

  const matchedCount = stats.matchedScholarships ?? 0;
  const appliedCount = stats.applicationsSubmitted ?? 0;
  const deadlinesCount = stats.upcomingDeadlines ?? 0;

  return (
    <div className="panel">
      {/* Greeting */}
      <h2 className="panel-title">{greeting}, {displayName}! 👋</h2>
      <p className="panel-sub">Here's your scholarship snapshot for today.</p>

      {/* Profile completion */}
      <div className="card profile-card">
        <div className="profile-card-header">
          <span className="profile-label">Profile completion</span>
          <span className="profile-pct">{completionPct}%</span>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${completionPct}%` }} />
        </div>
        {completionPct === 100 || missingItems.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#16a34a', fontSize: '0.85rem', fontWeight: 600, marginTop: '10px' }}>
            <span style={{ fontSize: '1rem' }}>✓</span>
            <span>Profile 100% complete</span>
          </div>
        ) : (
          <>
            <p className="profile-missing-label">
              {missingItems.length} {hasDocs ? 'items' : 'fields'} missing:
            </p>
            <div className="chip-row">
              {missingItems.map((item, idx) => {
                const label = typeof item === 'string' ? item : item.label || item.key;
                const isDoc = typeof item === 'object' && item.type === 'document';

                let targetSection = 'personal';
                if (typeof item === 'object') {
                  if (item.section) {
                    targetSection = item.section;
                  } else if (
                    item.page?.includes('academic') ||
                    ['level', 'course', 'institution', 'currentYear', 'marks', 'marks10', 'marks12', 'cgpa', 'previousQualification', 'previousPercentage', 'entranceExam'].includes(item.key)
                  ) {
                    targetSection = 'academic';
                  } else if (
                    item.page?.includes('financial') ||
                    ['income', 'incomeCertificateAvailable', 'guardianOccupation', 'familyMembers'].includes(item.key)
                  ) {
                    targetSection = 'financial';
                  }
                }

                return (
                  <a
                    key={item.key || idx}
                    href="#"
                    className="chip"
                    style={{ textDecoration: 'none', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.preventDefault();
                      if (isDoc) {
                        onNav('documents');
                      } else {
                        onNav('profile', targetSection);
                      }
                    }}
                    title={isDoc ? `Upload ${label} in Documents` : `Complete ${label} in ${targetSection} profile`}
                  >
                    {label}
                  </a>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Stats */}
      <div className="stats-row">
        <div
          className="stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onNav('scholarships')}
          role="button"
          tabIndex={0}
          title="View matched scholarships"
        >
          <div className="stat-number">{matchedCount}</div>
          <div className="stat-label">Matched scholarships</div>
        </div>
        <div
          className="stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onNav('applications')}
          role="button"
          tabIndex={0}
          title="View submitted applications"
        >
          <div className="stat-number">{appliedCount}</div>
          <div className="stat-label">Applications submitted</div>
        </div>
        <div className="stat-card">
          <div className="stat-number stat-warn">{deadlinesCount}</div>
          <div className="stat-label">Upcoming deadlines</div>
        </div>
      </div>

      {/* Recommended */}
      <h3 className="section-heading">Recommended for you</h3>
      {recommended.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '36px 20px', color: '#4a5a74' }}>
          <p style={{ margin: '0 0 16px', fontSize: '0.95rem' }}>
            No recommended scholarships yet. Complete your profile to see matches.
          </p>
          <a
            href="/onboarding"
            className="btn btn-primary btn-sm"
            style={{ textDecoration: 'none', display: 'inline-block' }}
          >
            Complete profile
          </a>
        </div>
      ) : (
        <div className="scholarship-grid">
          {recommended.map((item) => {
            const s = item.scholarship || item;
            const title = s.name || s.title;
            const provider = s.provider_name || s.provider;
            const status = item.status;
            const amountStr = formatAmount(s.amount, s.amount_period || s.amountPeriod);
            const deadlineStr = formatDate(s.deadline);
            const passed = item.conditionsMet?.passed;
            const total = item.conditionsMet?.total;

            return (
              <div key={s.id || s._id} className="scholarship-card">
                <div className="sc-header">
                  <div>
                    <div className="sc-title">{title}</div>
                    <div className="sc-provider">{provider}</div>
                  </div>
                  <DecisionBadge status={status} />
                </div>
                {total != null && total > 0 && (
                  <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: '-4px' }}>
                    {passed ?? 0} of {total} conditions met
                  </div>
                )}
                <div className="sc-meta">
                  <span className="sc-amount">{amountStr}</span>
                  <span className="sc-deadline">
                    Deadline: <strong>{deadlineStr}</strong>
                  </span>
                </div>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => onNav('scholarships')}
                >
                  View details
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Upcoming deadlines */}
      {upcoming.length > 0 && (
        <>
          <h3 className="section-heading">Upcoming deadlines</h3>
          <div className="deadline-list">
            {upcoming.map((d, i) => {
              const days = d.daysLeft != null ? d.daysLeft : daysUntil(d.deadline);
              return (
                <div key={d.scholarshipId || i} className={`deadline-item ${days <= 7 ? 'deadline-urgent' : ''}`}>
                  <span className="deadline-name">{d.name}</span>
                  <span className={`deadline-days ${days <= 7 ? 'text-red' : ''}`}>
                    {days <= 0 ? 'Due today' : `${days} day${days !== 1 ? 's' : ''} left`}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
