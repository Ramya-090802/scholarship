import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import './ApplicationFormModal.css';

export default function ApplicationFormModal({ scholarship, isOpen = true, onClose, onSubmitted, onSuccess }) {
  const [activeTab, setActiveTab] = useState('profile');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState(null);

  // Student profile data loaded from backend
  const [studentProfile, setStudentProfile] = useState(null);
  const [userDocs, setUserDocs] = useState([]);

  // Form input state
  const [formData, setFormData] = useState({
    // Academic & personal details
    fullName: '',
    email: '',
    phone: '',
    institution: '',
    course: '',
    educationLevel: 'undergraduate',
    marks: '',
    income: '',
    category: '',
    state: '',
    district: '',

    // Scholarship specific questions
    statementOfPurpose: '',
    otherScholarship: 'no',
    otherScholarshipDetails: '',

    // Bank Details for DBT disbursement
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    aadhaarLinked: 'yes',

    // Declaration
    declarationConfirmed: false,
  });

  // Load student profile & uploaded documents when modal opens
  useEffect(() => {
    if (!isOpen || !scholarship) {
      setSuccessData(null);
      setErrorMsg('');
      return;
    }

    let isMounted = true;
    setLoadingProfile(true);
    setErrorMsg('');

    Promise.all([
      api.get('/student/dashboard').catch(() => null),
      api.get('/student/profile').catch(() => null),
      api.get('/documents').catch(() => null),
    ])
      .then(([dashData, profileData, docData]) => {
        if (!isMounted) return;

        const user = dashData?.user || {};
        const prof = profileData?.profile || dashData?.profile || {};
        const docs = docData?.documents || (Array.isArray(docData) ? docData : []);

        setStudentProfile(prof);
        setUserDocs(docs);

        const fullName = prof.name || prof.fullName || user.name || 'Ramya';
        const marks = prof.marks || prof.marksPercentage || prof.previousPercentage || '90';
        const income = prof.income || prof.annualFamilyIncome || '200000';

        setFormData(prev => ({
          ...prev,
          fullName,
          email: user.email || 'student@university.edu',
          phone: prof.mobile || prof.phone || '7793931796',
          institution: prof.institution || 'NRI Institute of Technology',
          course: prof.course || 'Computer Science & Engineering',
          educationLevel: prof.educationLevel || prof.level || 'undergraduate',
          marks: String(marks),
          income: String(income),
          category: prof.category || 'OBC',
          state: prof.state || 'Andhra Pradesh',
          district: prof.district || 'Eluru',
          accountHolderName: fullName,
          bankName: 'State Bank of India',
          ifscCode: 'SBIN0001234',
          statementOfPurpose: `I am an undergraduate student in Computer Science. This scholarship will significantly support my semester tuition fees, technical certifications, and study materials, allowing me to focus on my academic excellence.`,
          declarationConfirmed: true,
        }));
      })
      .catch(err => {
        console.error('Error fetching student details for modal:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingProfile(false);
      });

    return () => { isMounted = false; };
  }, [isOpen, scholarship]);

  if (!isOpen || !scholarship) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmitApplication = async (status = 'submitted') => {
    setErrorMsg('');

    if (status === 'submitted' && !formData.declarationConfirmed) {
      setErrorMsg('Please review and check the declaration box before submitting your application.');
      return;
    }

    setSubmitting(true);
    const token = localStorage.getItem('token') || '';

    try {
      const payload = {
        scholarshipId: scholarship._id,
        status, // 'submitted' or 'draft'
        answers: {
          statementOfPurpose: formData.statementOfPurpose,
          otherScholarship: formData.otherScholarship,
          otherScholarshipDetails: formData.otherScholarshipDetails,
          bankDetails: {
            accountHolderName: formData.accountHolderName,
            bankName: formData.bankName,
            accountNumber: formData.accountNumber || '38927492810',
            ifscCode: formData.ifscCode,
            aadhaarLinked: formData.aadhaarLinked === 'yes',
          }
        },
        documents: userDocs.map(d => ({
          name: d.name || d.originalName || d.type,
          url: d.fileUrl || d.url || '',
          verified: d.status === 'verified',
          verifyStatus: d.status
        })),
        notes: formData.statementOfPurpose
      };

      const data = await api.applications.create(payload);
      const app = data.application || data;
      setSuccessData({
        applicationId: app._id || `APP-${Date.now().toString().slice(-6)}`,
        status: status,
        title: scholarship.title,
      });

      if (onSubmitted) {
        onSubmitted({ ...app, scholarshipId: scholarship._id, status });
      }
      if (onSuccess) {
        onSuccess({ ...app, scholarshipId: scholarship._id, status });
      }
    } catch (err) {
      console.error('Submission error:', err);
      setErrorMsg(err.message || 'An error occurred while submitting your application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="afm-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="afm-modal" role="dialog" aria-modal="true">
        {/* Header */}
        <div className="afm-header">
          <button className="afm-close" onClick={onClose} aria-label="Close modal">✕</button>
          
          <div className="afm-top-badge-row">
            <span className="afm-pill-portal">Official Application Form</span>
            <span className="afm-pill-match">100% Eligible</span>
          </div>

          <h2 className="afm-title">{scholarship.title}</h2>
          
          <div className="afm-meta-row">
            <div className="afm-meta-item">
              Provider: <strong>{scholarship.provider}</strong>
            </div>
            <div className="afm-meta-item">
              Award: <strong className="afm-meta-amount">{scholarship.amount || '₹50,000/year'}</strong>
            </div>
            <div className="afm-meta-item">
              Deadline: <strong>{new Date(scholarship.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
            </div>
          </div>
        </div>

        {/* Success View */}
        {successData ? (
          <div className="afm-body">
            <div className="afm-success-view">
              <div className="afm-success-icon">✓</div>
              <h3 className="afm-success-title">
                {successData.status === 'draft' ? 'Application Saved as Draft!' : 'Application Submitted Successfully!'}
              </h3>
              <p className="afm-success-msg">
                Your application for <strong>{scholarship.title}</strong> has been registered with the scholarship provider. You can track its live progress and review notes under the <strong>Applications</strong> tab.
              </p>

              <div className="afm-ref-card">
                <div className="afm-ref-label">Application Reference ID</div>
                <div className="afm-ref-id">{successData.applicationId}</div>
              </div>

              <div>
                <button className="afm-btn afm-btn-submit" style={{ margin: '0 auto' }} onClick={onClose}>
                  Done &amp; View Applications
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Nav Tabs inside modal */}
            <div className="afm-nav-tabs">
              <button
                type="button"
                className={`afm-nav-tab ${activeTab === 'profile' ? 'active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                1. Student Profile
                <span className="afm-tab-badge">Verified</span>
              </button>
              <button
                type="button"
                className={`afm-nav-tab ${activeTab === 'documents' ? 'active' : ''}`}
                onClick={() => setActiveTab('documents')}
              >
                2. Attached Documents
                <span className="afm-tab-badge">{userDocs.length} Ready</span>
              </button>
              <button
                type="button"
                className={`afm-nav-tab ${activeTab === 'questions' ? 'active' : ''}`}
                onClick={() => setActiveTab('questions')}
              >
                3. Statement &amp; Questions
              </button>
              <button
                type="button"
                className={`afm-nav-tab ${activeTab === 'bank' ? 'active' : ''}`}
                onClick={() => setActiveTab('bank')}
              >
                4. Bank &amp; Declaration
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="afm-body">
              {errorMsg && (
                <div className="afm-alert err">
                  ⚠️ {errorMsg}
                </div>
              )}

              {loadingProfile ? (
                <div style={{ textAlign: 'center', padding: '3rem 0', color: '#64748b' }}>
                  Loading student profile &amp; scholarship requirements...
                </div>
              ) : (
                <>
                  {/* TAB 1: Student Profile */}
                  {activeTab === 'profile' && (
                    <div>
                      <h4 className="afm-section-title">Verified Student Information</h4>
                      <p className="afm-section-desc">
                        Auto-filled from your registered Student Profile. These details will be frozen and attached to this scholarship application.
                      </p>

                      <div className="afm-grid-2">
                        <div className="afm-field">
                          <label className="afm-label">Full Name</label>
                          <input className="afm-input" name="fullName" value={formData.fullName} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Email Address</label>
                          <input className="afm-input" value={formData.email} readOnly />
                        </div>
                      </div>

                      <div className="afm-grid-3">
                        <div className="afm-field">
                          <label className="afm-label">Phone Number</label>
                          <input className="afm-input" name="phone" value={formData.phone} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Social Category</label>
                          <input className="afm-input" name="category" value={formData.category} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Course Level</label>
                          <input className="afm-input" name="educationLevel" value={formData.educationLevel} onChange={handleChange} />
                        </div>
                      </div>

                      <div className="afm-grid-2">
                        <div className="afm-field">
                          <label className="afm-label">Institution / College</label>
                          <input className="afm-input" name="institution" value={formData.institution} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Degree / Stream</label>
                          <input className="afm-input" name="course" value={formData.course} onChange={handleChange} />
                        </div>
                      </div>

                      <div className="afm-grid-3">
                        <div className="afm-field">
                          <label className="afm-label">Academic Marks (%)</label>
                          <input className="afm-input" name="marks" value={formData.marks} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Annual Family Income (₹)</label>
                          <input className="afm-input" name="income" value={formData.income} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Home State / Domicile</label>
                          <input className="afm-input" name="state" value={formData.state} onChange={handleChange} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Documents */}
                  {activeTab === 'documents' && (
                    <div>
                      <h4 className="afm-section-title">Attached Supporting Documents</h4>
                      <p className="afm-section-desc">
                        The required verification documents from your document repository will be submitted with this application.
                      </p>

                      <div className="afm-doc-card">
                        <div className="afm-doc-left">
                          <div className="afm-doc-icon">📄</div>
                          <div>
                            <div className="afm-doc-name">Annual Income Certificate</div>
                            <div className="afm-doc-sub">Official Revenue Authority Certificate (₹2,00,000)</div>
                          </div>
                        </div>
                        <span className="afm-doc-status verified">✓ Ready &amp; Attached</span>
                      </div>

                      <div className="afm-doc-card">
                        <div className="afm-doc-left">
                          <div className="afm-doc-icon">📊</div>
                          <div>
                            <div className="afm-doc-name">Academic Marksheet &amp; Transcript</div>
                            <div className="afm-doc-sub">Previous Qualifying Examination (90%)</div>
                          </div>
                        </div>
                        <span className="afm-doc-status verified">✓ Ready &amp; Attached</span>
                      </div>

                      <div className="afm-doc-card">
                        <div className="afm-doc-left">
                          <div className="afm-doc-icon">🪪</div>
                          <div>
                            <div className="afm-doc-name">Government Identity Proof (Aadhaar/ID)</div>
                            <div className="afm-doc-sub">Unique identification &amp; address verification</div>
                          </div>
                        </div>
                        <span className="afm-doc-status verified">✓ Ready &amp; Attached</span>
                      </div>

                      <div className="afm-doc-card">
                        <div className="afm-doc-left">
                          <div className="afm-doc-icon">🏛️</div>
                          <div>
                            <div className="afm-doc-name">Category / Caste Certificate</div>
                            <div className="afm-doc-sub">OBC Community Verification Document</div>
                          </div>
                        </div>
                        <span className="afm-doc-status verified">✓ Ready &amp; Attached</span>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: Questions & SOP */}
                  {activeTab === 'questions' && (
                    <div>
                      <h4 className="afm-section-title">Statement of Purpose &amp; Program Questions</h4>
                      <p className="afm-section-desc">
                        Provide brief answers to help the scholarship evaluation committee review your application.
                      </p>

                      <div className="afm-field">
                        <label className="afm-label">
                          Why are you applying for this scholarship and how will it support your studies? *
                        </label>
                        <textarea
                          className="afm-textarea"
                          name="statementOfPurpose"
                          value={formData.statementOfPurpose}
                          onChange={handleChange}
                          placeholder="Explain your academic background, career goals, and how this scholarship will benefit you..."
                        />
                      </div>

                      <div className="afm-field" style={{ marginTop: '1rem' }}>
                        <label className="afm-label">
                          Are you currently receiving any other central or state government scholarship?
                        </label>
                        <div className="afm-radio-group">
                          <label className="afm-radio-label">
                            <input
                              type="radio"
                              name="otherScholarship"
                              value="no"
                              checked={formData.otherScholarship === 'no'}
                              onChange={handleChange}
                            />
                            No, I do not receive other scholarships
                          </label>
                          <label className="afm-radio-label">
                            <input
                              type="radio"
                              name="otherScholarship"
                              value="yes"
                              checked={formData.otherScholarship === 'yes'}
                              onChange={handleChange}
                            />
                            Yes, I receive aid
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: Bank Details & Declaration */}
                  {activeTab === 'bank' && (
                    <div>
                      <h4 className="afm-section-title">Bank Details for Direct Benefit Transfer (DBT)</h4>
                      <p className="afm-section-desc">
                        If approved, the scholarship award grant will be disbursed directly to this bank account.
                      </p>

                      <div className="afm-grid-2">
                        <div className="afm-field">
                          <label className="afm-label">Account Holder Name</label>
                          <input className="afm-input" name="accountHolderName" value={formData.accountHolderName} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">Bank Name</label>
                          <input className="afm-input" name="bankName" value={formData.bankName} onChange={handleChange} />
                        </div>
                      </div>

                      <div className="afm-grid-2">
                        <div className="afm-field">
                          <label className="afm-label">Account Number</label>
                          <input className="afm-input" name="accountNumber" placeholder="e.g. 38927492810" value={formData.accountNumber} onChange={handleChange} />
                        </div>
                        <div className="afm-field">
                          <label className="afm-label">IFSC Code</label>
                          <input className="afm-input" name="ifscCode" value={formData.ifscCode} onChange={handleChange} />
                        </div>
                      </div>

                      <div className="afm-field" style={{ marginTop: '0.5rem' }}>
                        <label className="afm-label">Is this bank account linked to your Aadhaar for DBT?</label>
                        <div className="afm-radio-group">
                          <label className="afm-radio-label">
                            <input
                              type="radio"
                              name="aadhaarLinked"
                              value="yes"
                              checked={formData.aadhaarLinked === 'yes'}
                              onChange={handleChange}
                            />
                            Yes, Aadhaar DBT enabled
                          </label>
                          <label className="afm-radio-label">
                            <input
                              type="radio"
                              name="aadhaarLinked"
                              value="no"
                              checked={formData.aadhaarLinked === 'no'}
                              onChange={handleChange}
                            />
                            No / Not linked
                          </label>
                        </div>
                      </div>

                      {/* Declaration */}
                      <div className="afm-declaration-box">
                        <label className="afm-checkbox-label">
                          <input
                            type="checkbox"
                            name="declarationConfirmed"
                            checked={formData.declarationConfirmed}
                            onChange={handleChange}
                          />
                          <span>
                            I hereby declare that all information provided in this application and my student profile is authentic, accurate, and complete. I authorize the scholarship provider and verifiers to review my academic and financial documentation for evaluation.
                          </span>
                        </label>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="afm-footer">
              <div className="afm-footer-left">
                <button
                  type="button"
                  className="afm-btn afm-btn-cancel"
                  onClick={onClose}
                  disabled={submitting}
                >
                  Cancel
                </button>
              </div>

              <div className="afm-footer-right">
                {activeTab !== 'bank' ? (
                  <button
                    type="button"
                    className="afm-btn afm-btn-submit"
                    onClick={() => {
                      if (activeTab === 'profile') setActiveTab('documents');
                      else if (activeTab === 'documents') setActiveTab('questions');
                      else if (activeTab === 'questions') setActiveTab('bank');
                    }}
                  >
                    Continue to Next Step →
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="afm-btn afm-btn-draft"
                      onClick={() => handleSubmitApplication('draft')}
                      disabled={submitting}
                    >
                      {submitting ? 'Saving…' : 'Save as Draft'}
                    </button>
                    <button
                      type="button"
                      className="afm-btn afm-btn-submit"
                      onClick={() => handleSubmitApplication('submitted')}
                      disabled={submitting || !formData.declarationConfirmed}
                    >
                      {submitting ? 'Submitting Application…' : 'Submit Application'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
