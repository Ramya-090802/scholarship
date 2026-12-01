import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import { StatusBadge } from './StudentIcons.js';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function StudentApplicationsPage({ applications: initial = [] }) {
  const [apps, setApps] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api.get('/student/applications')
      .then((data) => {
        if (!isMounted) return;
        const list = data.applications || (Array.isArray(data) ? data : []);
        if (list.length > 0) {
          const mapped = list.map((a) => ({
            _id: a._id,
            scholarshipTitle: a.scholarshipTitle || a.scholarshipId?.title || 'Scholarship Scheme',
            provider: a.provider || a.scholarshipId?.provider || 'Scholarship Provider',
            submittedAt: a.submittedAt || a.createdAt || null,
            status: a.status || 'draft',
          }));
          setApps(mapped);
        } else if (initial.length > 0) {
          setApps(initial);
        } else {
          setApps([]);
        }
      })
      .catch(() => {
        if (isMounted) setApps(initial.length > 0 ? initial : []);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const TABS = ['all', 'draft', 'submitted', 'under_review', 'needs_action', 'approved', 'rejected'];
  const TAB_LABELS = {
    all: 'All Applications',
    draft: 'Draft',
    submitted: 'Submitted',
    under_review: 'Under Review',
    needs_action: 'Needs Action',
    approved: 'Approved',
    rejected: 'Rejected',
  };

  const filtered = tab === 'all' ? apps : apps.filter((a) => a.status === tab);

  return (
    <div className="panel">
      <div>
        <h2 className="panel-title">Application Status Tracker</h2>
        <p className="panel-sub">
          Monitor real-time verification and award status for all submitted scholarship applications.
        </p>
      </div>

      <div className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`tab-btn ${tab === t ? 'tab-active' : ''}`}
            onClick={() => setTab(t)}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="app-list">
        {loading ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '40px' }}>
            Loading your applications…
          </div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '50px 20px' }}>
            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📄</div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)' }}>
              No applications found in this tab.
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--color-muted)', marginTop: '4px' }}>
              Apply to recommended scholarships to see them tracked here.
            </p>
          </div>
        ) : (
          filtered.map((a) => (
            <div key={a._id} className="app-card">
              <div className="app-card-body">
                <div>
                  <div className="app-title">{a.scholarshipTitle}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--color-muted)', marginTop: '2px' }}>
                    {a.provider}
                  </div>
                  <div className="app-date">
                    {a.submittedAt ? `Submitted on ${formatDate(a.submittedAt)}` : 'Draft application'}
                  </div>
                </div>

                <div className="app-card-right">
                  <StatusBadge status={a.status} />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
