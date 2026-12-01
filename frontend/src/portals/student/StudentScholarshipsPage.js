import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import { Icons, MatchBadge } from './StudentIcons.js';
import ApplicationFormModal from './ApplicationFormModal.js';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeRules(rawRules) {
  if (!Array.isArray(rawRules)) return [];
  return rawRules.map((r) => ({
    rule: r.rule || r.name || 'Rule',
    passed: r.passed === true || r.status === 'pass',
    studentValue: r.studentValue || r.reason || 'Verified',
    clauseRef: r.clauseRef || r.threshold || 'Clause 1',
  }));
}

export default function StudentScholarshipsPage({
  scholarships: initial = [],
  onApplySuccess = () => {},
}) {
  const [scholarships, setScholarships] = useState(initial.map((s) => ({ ...s })));
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [matchFilter, setMatchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedScholarship, setSelectedScholarship] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api.get('/student/scholarships')
      .then((data) => {
        if (!isMounted) return;
        const list = data.scholarships || (Array.isArray(data) ? data : []);
        if (list.length > 0) {
          const mapped = list.map((s) => ({
            _id: s._id,
            title: s.title,
            provider: s.provider,
            amount: s.amount || '₹50,000/year',
            deadline: s.deadline,
            matchPct: s.matchScore ?? s.match_score ?? s.matchPct ?? 0,
            saved: Boolean(s.saved),
            applied: Boolean(s.applied),
            rules: normalizeRules(s.rulesChecked || s.eligibilityResult?.rulesChecked || s.rules),
          }));
          setScholarships(mapped);
        } else if (initial.length > 0) {
          setScholarships(initial.map((s) => ({ ...s })));
        } else {
          setScholarships([]);
        }
      })
      .catch(() => {
        if (isMounted) setScholarships(initial.length > 0 ? initial.map((s) => ({ ...s })) : []);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const toggleSave = async (id) => {
    const target = scholarships.find((s) => s._id === id);
    const newSaved = !target?.saved;
    setScholarships((prev) =>
      prev.map((s) => (s._id === id ? { ...s, saved: newSaved } : s))
    );
    try {
      if (newSaved) {
        await api.post('/student/saved-scholarships', { scholarshipId: id });
      } else {
        await api.delete(`/student/saved-scholarships/${id}`);
      }
    } catch (e) {
      console.warn('Failed to toggle save on backend:', e.message);
    }
  };

  const filtered = scholarships.filter((s) => {
    const matchSearch =
      s.title?.toLowerCase().includes(search.toLowerCase()) ||
      s.provider?.toLowerCase().includes(search.toLowerCase());
    const pct = s.matchPct ?? s.matchScore ?? s.match_score ?? 0;
    const matchLevel =
      matchFilter === 'all'
        ? true
        : matchFilter === 'high'
        ? pct > 70
        : matchFilter === 'medium'
        ? pct >= 40 && pct <= 70
        : pct < 40;
    const matchStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'saved'
        ? s.saved
        : statusFilter === 'applied'
        ? s.applied
        : true;
    return matchSearch && matchLevel && matchStatus;
  });

  const saved = scholarships.filter((s) => s.saved);

  return (
    <div className="panel">
      <div>
        <h2 className="panel-title">Explore &amp; Match Scholarships</h2>
        <p className="panel-sub">
          Discover opportunities matched against your profile with statutory eligibility breakdowns.
        </p>
      </div>

      <div className="filter-row">
        <div className="search-wrap">
          <span className="search-icon">{Icons.search}</span>
          <input
            type="text"
            className="search-input"
            placeholder="Search by title, field, or provider…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="filter-select"
          value={matchFilter}
          onChange={(e) => setMatchFilter(e.target.value)}
        >
          <option value="all">All Match Levels</option>
          <option value="high">High Match (&gt;70%)</option>
          <option value="medium">Medium Match (40–70%)</option>
          <option value="low">Low Match (&lt;40%)</option>
        </select>

        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Applications</option>
          <option value="saved">Saved Only</option>
          <option value="applied">Applied</option>
        </select>
      </div>

      {/* Main List */}
      <div className="sc-list">
        {loading ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '40px' }}>
            Loading recommended scholarships…
          </div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '40px' }}>
            No scholarships found matching your filters.
          </div>
        ) : (
          filtered.map((s) => (
            <div key={s._id} className="sc-detail-card">
              <div className="sc-detail-header">
                <div>
                  <div className="sc-title">{s.title}</div>
                  <div className="sc-provider">{s.provider}</div>
                </div>
                <div className="sc-header-right">
                  <div className="sc-amount">{s.amount}</div>
                  <MatchBadge pct={s.matchPct} />
                </div>
              </div>

              {s.rules && s.rules.length > 0 && (
                <div className="rules-table">
                  {s.rules.map((r, idx) => (
                    <div
                      key={idx}
                      className={`rule-row ${r.passed ? 'rule-pass' : 'rule-fail'}`}
                    >
                      <span className="rule-icon">{r.passed ? '✓' : '✗'}</span>
                      <span className="rule-name">{r.rule}</span>
                      <span className="rule-value">{r.studentValue}</span>
                      <span className="rule-clause">{r.clauseRef}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="sc-actions">
                <button
                  type="button"
                  className={`btn ${s.saved ? 'btn-saved' : 'btn-outline'} btn-sm`}
                  onClick={() => toggleSave(s._id)}
                >
                  {s.saved ? '★ Saved' : '☆ Save for Later'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setSelectedScholarship(s);
                    setApplyModalOpen(true);
                  }}
                  disabled={s.applied}
                >
                  {s.applied ? 'Applied' : 'Apply Now'}
                </button>
                <span className="sc-deadline-sm">
                  Deadline: {formatDate(s.deadline)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Saved Shortlist */}
      {saved.length > 0 && (
        <div style={{ marginTop: '24px' }}>
          <h3 className="section-heading">Saved Shortlist ({saved.length})</h3>
          <div className="shortlist" style={{ marginTop: '12px' }}>
            {saved.map((s) => (
              <div key={s._id} className="shortlist-item">
                <div>
                  <span className="shortlist-title">{s.title}</span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)', marginLeft: '12px' }}>
                    {s.amount} • Due {formatDate(s.deadline)}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setSelectedScholarship(s);
                    setApplyModalOpen(true);
                  }}
                  disabled={s.applied}
                >
                  {s.applied ? 'Applied' : 'Apply'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {applyModalOpen && selectedScholarship && (
        <ApplicationFormModal
          scholarship={selectedScholarship}
          onClose={() => {
            setApplyModalOpen(false);
            setSelectedScholarship(null);
          }}
          onSuccess={() => {
            setScholarships((prev) =>
              prev.map((s) => (s._id === selectedScholarship._id ? { ...s, applied: true } : s))
            );
            onApplySuccess();
          }}
        />
      )}
    </div>
  );
}
