import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import { Icons } from './ProviderIcons.js';

export default function ProviderRuleBuilderPage({ initialRules = null }) {
  const [rules, setRules] = useState(initialRules || []);
  const [loading, setLoading] = useState(!initialRules);

  useEffect(() => {
    if (initialRules && initialRules.length > 0) {
      setRules(initialRules);
      setLoading(false);
      return;
    }

    let isMounted = true;
    api.provider
      .rules()
      .then((res) => {
        if (isMounted && res?.rules) {
          setRules(res.rules);
        }
      })
      .catch((err) => console.error('Failed to load rules:', err))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [initialRules]);

  const activeRulesList =
    rules.length > 0
      ? rules
      : [
          {
            clause: 'Clause 1(a) — Economic Need',
            title: 'Annual Family Income Threshold',
            condition: 'Parental / Guardian gross annual income <= ₹2,50,000 as stated on Tahsildar Income Certificate.',
            mandatory: true,
          },
          {
            clause: 'Clause 1(b) — Academic Excellence',
            title: 'Minimum Qualifying Marks',
            condition: 'Aggregate score >= 75% in qualifying Class XII or undergraduate semester examination.',
            mandatory: true,
          },
          {
            clause: 'Clause 2(a) — STEM Discipline Mandate',
            title: 'Approved Degree Programs',
            condition: 'Enrolled in B.Tech, B.E., B.Sc (Computer Science / IT / Electronics / AI & Data Science).',
            mandatory: true,
          },
          {
            clause: 'Clause 3 — Affirmative Action',
            title: 'Category & Gender Preference',
            condition: 'Female applicants receive a statutory +15% AI scoring boost in ranking matrix.',
            mandatory: false,
          },
        ];

  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Scholarship Eligibility Rule Matrix</h1>
          <p className="pd-header-sub">
            Formal rule clauses audited against candidate profiles and OCR-extracted certificates.
          </p>
        </div>
      </div>

      {/* ── Rules Card ── */}
      <div className="pd-card">
        <div className="pd-section-header" style={{ marginBottom: '1.25rem' }}>
          <div>
            <h3 className="pd-section-title">Active Statutory Clauses</h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--pd-muted)' }}>
              Deterministic eligibility criteria evaluated before application submission.
            </p>
          </div>
          <span className="pd-badge pd-badge-approved">AI Verification Enabled</span>
        </div>

        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--pd-muted)' }}>
            Loading statutory clauses…
          </div>
        ) : (
          <div className="pd-rules-section">
            {activeRulesList.map((rule, idx) => (
              <div key={idx} className="pd-rule-item">
                <div className="pd-rule-row">
                  <div className="pd-rule-title">
                    <span className="pd-rule-status-icon" style={{ color: '#15803d' }}>
                      {Icons.check || '✓'}
                    </span>
                    <span>{rule.title}</span>
                  </div>
                  <span className="pd-rule-clause">{rule.clause}</span>
                </div>
                <div className="pd-rule-content">
                  {rule.condition}
                </div>
                <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem' }}>
                  <span className={`pd-badge ${rule.mandatory ? 'pd-badge-approved' : 'pd-badge-under_review'}`}>
                    {rule.mandatory ? 'Mandatory Statutory Gate' : 'Weighted Preference Boost'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
