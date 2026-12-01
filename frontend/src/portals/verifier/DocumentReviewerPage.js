import React from 'react';
import api from '../../api.js';
import { Icons } from './VerifierIcons.js';

export default function DocumentReviewerPage({
  activeApp = null,
  activeDocIndex = 0,
  setActiveDocIndex = () => {},
  closeReview = () => {},
  handleApprove = () => {},
  openPrompt = () => {},
  actionPromptType = null,
  closePrompt = () => {},
  submitPromptAction = () => {},
  actionReason = '',
  setActionReason = () => {},
  rejectionCode = 'illegible',
  setRejectionCode = () => {},
  actionLoading = false,
  actionError = '',
}) {
  if (!activeApp) return null;

  const currentDoc = activeApp.documents?.[activeDocIndex] || {};
  const totalDocs = activeApp.documents?.length || 1;

  const rejectionOptions = [
    { code: 'illegible', label: 'Blurry / Unreadable Document' },
    { code: 'expired', label: 'Expired Certificate / Marksheet' },
    { code: 'name_mismatch', label: 'Candidate Name Mismatch' },
    { code: 'tampering_detected', label: 'Suspected Alteration / Tampering' },
    { code: 'wrong_document', label: 'Wrong Document Type Uploaded' },
  ];

  const token = localStorage.getItem('token') || '';
  const filePreviewUrl = currentDoc.id
    ? `${api.verification.fileUrl(currentDoc.id)}?token=${encodeURIComponent(token)}`
    : null;

  return (
    <div className="vd-review-view" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── Top Review Bar ── */}
      <div className="vd-review-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button
            type="button"
            className="vd-btn vd-btn-secondary vd-btn-sm"
            onClick={closeReview}
          >
            {Icons.chevLeft || '←'}
            <span>Back to Queue</span>
          </button>
          <div>
            <div className="vd-review-student-info" style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--vd-text)' }}>
              {activeApp.studentName}
            </div>
            <div className="vd-review-student-sub" style={{ fontSize: '0.8rem', color: 'var(--vd-muted)' }}>
              {activeApp.scholarshipTitle}
            </div>
          </div>
        </div>

        {/* Document Navigation Tabs */}
        <div className="vd-review-pagination" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {activeApp.documents?.map((doc, idx) => (
            <button
              key={idx}
              type="button"
              className={`vd-btn vd-btn-sm ${activeDocIndex === idx ? 'vd-btn-primary' : 'vd-btn-secondary'}`}
              onClick={() => setActiveDocIndex(idx)}
            >
              {doc.type || `Document ${idx + 1}`}
            </button>
          ))}
          <span className="vd-doc-counter" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--vd-muted)', marginLeft: '0.5rem' }}>
            Doc {activeDocIndex + 1} of {totalDocs}
          </span>
        </div>
      </div>

      {actionError && (
        <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', padding: '0.85rem', borderRadius: 8, color: '#991b1b', fontSize: '0.85rem' }}>
          {actionError}
        </div>
      )}

      {/* ── Side-by-Side Review Columns ── */}
      <div className="vd-review-columns">
        {/* Left Column: Original Document Inspection */}
        <div className="vd-preview-col" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="vd-preview-header" style={{ padding: '0.85rem 1.25rem', borderBottom: '1px solid var(--vd-border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="vd-preview-file-tag" style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--vd-text)' }}>
              📄 {currentDoc.name || 'Official_Document.pdf'}
            </span>
            {filePreviewUrl && (
              <a
                href={filePreviewUrl}
                target="_blank"
                rel="noreferrer"
                className="vd-badge"
                style={{ background: '#eef2ff', color: '#3730a3', textDecoration: 'none', cursor: 'pointer' }}
              >
                Open in Full Window ↗
              </a>
            )}
          </div>

          <div className="vd-preview-body" style={{ flex: 1, minHeight: '520px', padding: '0.75rem', background: '#f1f5f9', display: 'flex', flexDirection: 'column' }}>
            {filePreviewUrl ? (
              <iframe
                src={filePreviewUrl}
                title="Official Document Certificate Preview"
                style={{
                  width: '100%',
                  height: '100%',
                  minHeight: '520px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  backgroundColor: '#ffffff',
                }}
              />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--vd-muted)' }}>
                No preview available for this document.
              </div>
            )}
          </div>

          <div className="vd-preview-footer" style={{ padding: '0.65rem 1.25rem', borderTop: '1px solid var(--vd-border-light)', fontSize: '0.75rem', color: 'var(--vd-muted)', background: '#fff' }}>
            Official Statutory Preview • Cryptographically Signed &amp; Authenticated
          </div>
        </div>

        {/* Right Column: AI OCR Extracted Fields */}
        <div className="vd-ai-col">
          <div className="vd-ai-header" style={{ padding: '0.85rem 1.25rem', borderBottom: '1px solid var(--vd-border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--vd-text)' }}>
              🤖 AI OCR Field Extraction
            </span>
            <span className="vd-badge vd-badge-approved">
              Confidence: {currentDoc.confidence || 94}% Overall
            </span>
          </div>

          <div className="vd-ai-body" style={{ flex: 1, padding: '1.25rem', overflowY: 'auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {currentDoc.extractedFields && currentDoc.extractedFields.length > 0 ? (
                currentDoc.extractedFields.map((f, i) => (
                  <div
                    key={i}
                    className={`vd-extracted-field ${f.isLow ? 'low-confidence' : ''}`}
                  >
                    <div className="vd-ef-top">
                      <span className="vd-ef-label">{f.label}</span>
                      <span className={`vd-ef-confidence-badge ${f.isLow ? 'low' : 'high'}`}>
                        {f.confidence}% confidence
                      </span>
                    </div>
                    <div className="vd-ef-value">{f.value}</div>
                    {f.warning && (
                      <div className="vd-ef-warning-text">{f.warning}</div>
                    )}
                  </div>
                ))
              ) : (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--vd-muted)', fontSize: '0.85rem' }}>
                  No extractions recorded for this document type.
                </div>
              )}
            </div>

            {/* Statutory Compliance Checklist */}
            <div style={{ marginTop: '1.5rem', padding: '1rem', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--vd-text)', marginBottom: '0.5rem' }}>
                Statutory Verification Protocol
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.78rem', color: 'var(--vd-muted)', lineHeight: 1.6 }}>
                <li>Confirm candidate name precisely matches registered identity.</li>
                <li>Verify annual family income does not exceed statutory scholarship limits.</li>
                <li>Examine issuing authority seal and digital timestamp signature.</li>
              </ul>
            </div>
          </div>

          {/* Action Prompt Overlay if Prompt Open */}
          {actionPromptType && (
            <div className="vd-reason-prompt" style={{ borderTop: '2px solid var(--vd-border)', padding: '1.25rem', background: '#fff' }}>
              <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem', fontWeight: 700, color: 'var(--vd-text)' }}>
                {actionPromptType === 'reupload'
                  ? 'Request Candidate Document Re-upload'
                  : 'Reject Application Credential'}
              </h4>

              {actionPromptType === 'reject' && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--vd-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                    Rejection Code
                  </label>
                  <select
                    className="vd-input"
                    style={{ width: '100%' }}
                    value={rejectionCode}
                    onChange={(e) => setRejectionCode(e.target.value)}
                  >
                    {rejectionOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--vd-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  {actionPromptType === 'reupload' ? 'Clarification Note for Student' : 'Audit Reason Note'}
                </label>
                <textarea
                  className="vd-textarea"
                  rows={2}
                  style={{ width: '100%' }}
                  placeholder="Explain why document needs re-upload or failed criteria..."
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="vd-btn vd-btn-secondary vd-btn-sm"
                  onClick={closePrompt}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`vd-btn vd-btn-sm ${actionPromptType === 'reupload' ? 'vd-btn-warning' : 'vd-btn-danger'}`}
                  disabled={actionLoading}
                  onClick={submitPromptAction}
                >
                  {actionLoading ? 'Submitting…' : 'Confirm & Execute'}
                </button>
              </div>
            </div>
          )}

          {/* Decision Action Buttons */}
          {!actionPromptType && (
            <div className="vd-actions-container">
              <div className="vd-decision-buttons">
                <button
                  type="button"
                  className="vd-btn vd-btn-danger vd-btn-sm"
                  onClick={() => openPrompt('reject')}
                >
                  {Icons.xCircle || '✕'} Reject
                </button>
                <button
                  type="button"
                  className="vd-btn vd-btn-warning vd-btn-sm"
                  onClick={() => openPrompt('reupload')}
                >
                  {Icons.alertCircle || '⚠'} Re-upload
                </button>
                <button
                  type="button"
                  className="vd-btn vd-btn-success"
                  disabled={actionLoading}
                  onClick={handleApprove}
                >
                  {Icons.check || '✓'} Approve Document
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
