import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import './OnboardingPage.css';

const LogoIcon = () => (
  <svg width="36" height="36" viewBox="0 0 128 128" aria-hidden="true">
    <rect width="128" height="128" rx="28" fill="#1F4FD8"/>
    <path d="M38 62v20c0 9 12 15 26 15s26-6 26-15V62L64 76z" fill="#fff" fillOpacity=".82"/>
    <path d="M64 24 114 49 64 74 14 49z" fill="#fff"/>
    <path d="M51 49l10 9 17-17" fill="none" stroke="#1F4FD8" strokeWidth="7" strokeLinecap="round"/>
    <path d="M110 51v30" stroke="#F2B53D" strokeWidth="5" strokeLinecap="round"/>
    <circle cx="110" cy="87" r="7" fill="#F2B53D"/>
  </svg>
);

export default function OnboardingPage() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState('');
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    // Fetch logged-in user details
    api.auth.me()
      .then(res => {
        const u = res?.user || res;
        if (u?.name) setUserName(u.name.split(' ')[0]);
      })
      .catch(() => {});
  }, []);

  const handleContinue = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      // Save consent choice
      await api.profile.consent({ consent });
      // Direct student to profile page
      navigate('/dashboard/profile');
    } catch (err) {
      // Fallback navigate anyway if already granted or endpoint succeeds
      navigate('/dashboard/profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="onboarding-page-wrapper">
      <div className="onboarding-modal-card">
        {/* Brand header */}
        <div className="onboarding-header">
          <div className="brand-badge">
            <LogoIcon />
            <div className="brand-text">
              <span className="brand-title">Scholarship Navigator</span>
              <span className="brand-tag">AI</span>
            </div>
          </div>
          <h1 className="welcome-headline">
            Welcome{userName ? `, ${userName}` : ''}! 🎓
          </h1>
          <p className="welcome-subhead">
            Find and win scholarships you genuinely qualify for using verified eligibility rules.
            Here is how it works in 3 simple steps:
          </p>
        </div>

        {/* 3 Step Explanation Cards */}
        <div className="steps-container">
          <div className="step-card">
            <div className="step-number-badge">1</div>
            <div className="step-content">
              <h3>Complete Your Profile</h3>
              <p>Enter your academic marks, family income, and demographic details. Official rules evaluate against these exact verified fields.</p>
            </div>
          </div>

          <div className="step-card">
            <div className="step-number-badge">2</div>
            <div className="step-content">
              <h3>Upload & Confirm Documents</h3>
              <p>Upload marksheets and income certificates. AI extracts the values, and you confirm them before verification.</p>
            </div>
          </div>

          <div className="step-card">
            <div className="step-number-badge">3</div>
            <div className="step-content">
              <h3>Get Matched & Apply</h3>
              <p>Receive matched scholarships with clause-by-clause eligibility breakdowns, deadline reminders, and 1-click application tracking.</p>
            </div>
          </div>
        </div>

        {/* Consent Section */}
        <div className="consent-section">
          <label className="consent-checkbox-label">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="consent-checkbox"
            />
            <span className="consent-text">
              I agree to document data extraction and verification for scholarship matching.
              (Values are only used after your explicit confirmation).
            </span>
          </label>
        </div>

        {errorMsg && <div className="onboarding-error-box">{errorMsg}</div>}

        {/* Action Button */}
        <div className="onboarding-action-row">
          <button
            onClick={handleContinue}
            disabled={loading}
            className="btn-start-profile"
          >
            {loading ? 'Setting up...' : 'Continue to My Profile →'}
          </button>
        </div>
      </div>
    </div>
  );
}
