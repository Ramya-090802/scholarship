import React, { useState, useEffect, useRef } from 'react';
import api from '../../api';
import './AccessRequestModal.css';

export default function AccessRequestModal({ isOpen, onClose, initialRole = 'provider' }) {
  const [role, setRole] = useState(initialRole);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    organization: '',
    message: '',
    consent: false,
    website: '', // honeypot
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const modalRef = useRef(null);

  useEffect(() => {
    setRole(initialRole);
    setError('');
    setSuccess(false);
  }, [initialRole, isOpen]);

  // Trap focus and handle Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    if (modalRef.current) {
      const firstInput = modalRef.current.querySelector('input, select, textarea');
      if (firstInput) firstInput.focus();
    }

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.name.trim() || formData.name.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setError('Please provide a valid official email address.');
      return;
    }
    if (!formData.organization.trim() || formData.organization.length < 2) {
      setError('Please enter your organization or institution name.');
      return;
    }
    if (!formData.message.trim() || formData.message.length < 10) {
      setError('Please describe your purpose for workspace access (at least 10 characters).');
      return;
    }
    if (!formData.consent) {
      setError('You must agree to credentials verification to proceed.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.public.requestAccess({
        role,
        name: formData.name,
        email: formData.email,
        organization: formData.organization,
        message: formData.message,
        consent: formData.consent,
        website: formData.website,
      });

      setSuccess(true);
      setSuccessMsg(res.message || 'Thanks. Our team will review your request and email you within 2 working days.');
    } catch (err) {
      setError(err.message || 'Failed to submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="arm-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="arm-title"
    >
      <div className="arm-modal" ref={modalRef}>
        <button type="button" className="arm-close" onClick={onClose} aria-label="Close dialog">
          &times;
        </button>

        {success ? (
          <div className="arm-alert-success">
            <h3>Request Submitted</h3>
            <p>{successMsg}</p>
            <button type="button" onClick={onClose} className="arm-submit-btn">
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h2 id="arm-title" className="arm-title">
              Request Workspace Access
            </h2>
            <p className="arm-subtitle">
              Apply for authorized access to the {role === 'provider' ? 'Scholarship Provider' : 'Verifier'} Portal.
            </p>

            {error && <div className="arm-alert-error" role="alert">{error}</div>}

            <div className="arm-group">
              <label htmlFor="arm-role-select" className="arm-label">Portal Requested</label>
              <select
                id="arm-role-select"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="arm-select"
              >
                <option value="provider">Provider Portal (Institutions & Trusts)</option>
                <option value="verifier">Verifier Portal (Auditors & Reviewers)</option>
              </select>
            </div>

            <div className="arm-group">
              <label htmlFor="arm-name" className="arm-label">Full Name *</label>
              <input
                id="arm-name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g. Dr. Rajesh Kumar"
                className="arm-input"
                required
              />
            </div>

            <div className="arm-group">
              <label htmlFor="arm-email" className="arm-label">Official Email Address *</label>
              <input
                id="arm-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="e.g. rajesh@university.edu.in"
                className="arm-input"
                required
              />
            </div>

            <div className="arm-group">
              <label htmlFor="arm-org" className="arm-label">Organization or Institution *</label>
              <input
                id="arm-org"
                type="text"
                name="organization"
                value={formData.organization}
                onChange={handleChange}
                placeholder="e.g. State Higher Education Department"
                className="arm-input"
                required
              />
            </div>

            <div className="arm-group">
              <label htmlFor="arm-message" className="arm-label">Why do you need access? *</label>
              <textarea
                id="arm-message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder="Briefly describe your scholarship schemes or verification duties..."
                className="arm-textarea"
                rows="3"
                required
              />
            </div>

            {/* Honeypot anti-spam */}
            <div style={{ display: 'none', position: 'absolute', left: '-9999px' }} aria-hidden="true">
              <label htmlFor="arm-website">Website</label>
              <input
                id="arm-website"
                type="text"
                name="website"
                tabIndex="-1"
                autoComplete="off"
                value={formData.website}
                onChange={handleChange}
              />
            </div>

            <div className="arm-checkbox-group">
              <input
                id="arm-consent"
                type="checkbox"
                name="consent"
                checked={formData.consent}
                onChange={handleChange}
                required
              />
              <label htmlFor="arm-consent">
                I agree to verify organization credentials and adhere to platform governance policies.
              </label>
            </div>

            <button type="submit" disabled={submitting} className="arm-submit-btn">
              {submitting ? 'Submitting...' : 'Submit request'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
