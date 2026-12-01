import React from 'react';
import { Icons } from './ProviderIcons.js';

export default function ProviderProgramsPage({
  scholarships = [],
  scholarshipDrawerOpen = false,
  setScholarshipDrawerOpen = () => {},
  editingScholarshipId = null,
  scholarshipForm = {},
  setScholarshipForm = () => {},
  handleSaveScholarship = () => {},
  handleDuplicateScholarship = () => {},
  handleCloseScholarship = () => {},
  handleReopenScholarship = () => {},
  handleDeleteScholarship = () => {},
  openCreateDrawer = () => {},
  openEditDrawer = () => {},
  toggleMultiSelectOption = () => {},
  EDUCATION_LEVEL_OPTIONS = ['undergraduate', 'postgraduate', 'diploma', 'phd'],
  STATE_OPTIONS = ['All India', 'Maharashtra', 'Karnataka', 'Tamil Nadu', 'Delhi', 'Uttar Pradesh'],
  CATEGORY_OPTIONS = ['General', 'OBC', 'SC', 'ST', 'EWS'],
}) {
  return (
    <div>
      {/* ── Header Banner ── */}
      <div className="pd-header-banner">
        <div>
          <h1>Scholarship Programs</h1>
          <p className="pd-header-sub">
            Create, manage, and monitor grant schemes and their statutory eligibility matrices.
          </p>
        </div>
        <button
          type="button"
          className="pd-btn pd-btn-primary"
          onClick={openCreateDrawer}
        >
          {Icons.plus || '＋'}
          <span>Create Scholarship</span>
        </button>
      </div>

      {/* ── Scholarships Grid ── */}
      <div className="pd-scholarships-grid">
        {scholarships.map((sch) => {
          const isClosed = sch.status === 'closed';
          return (
            <div key={sch._id || sch.id} className="pd-scholarship-card">
              <div className="pd-sc-header">
                <span className={`pd-badge ${isClosed ? 'pd-badge-draft' : 'pd-badge-approved'}`}>
                  {isClosed ? 'Closed' : 'Active'}
                </span>
                <span className="pd-sc-amount">{sch.amount || '₹75,000'}</span>
              </div>

              <div style={{ marginTop: '0.85rem' }}>
                <h3 className="pd-sc-title">{sch.title}</h3>
                <p className="pd-sc-desc">
                  {sch.description || 'Institutional grant program for deserving students.'}
                </p>
              </div>

              <div className="pd-sc-meta" style={{ marginTop: '1rem', borderTop: '1px solid var(--pd-border-light)', paddingTop: '0.85rem' }}>
                <div className="pd-sc-meta-row">
                  <span>Application Deadline:</span>
                  <span className="pd-sc-meta-val">{sch.deadline || '31 Dec 2025'}</span>
                </div>
                <div className="pd-sc-meta-row">
                  <span>Beneficiary Seats:</span>
                  <span className="pd-sc-meta-val">{sch.totalSlots || sch.seats || 100} slots</span>
                </div>
              </div>

              <div className="pd-sc-actions" style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                <button
                  type="button"
                  className="pd-btn pd-btn-secondary pd-btn-sm"
                  onClick={() => openEditDrawer(sch)}
                >
                  Edit
                </button>
                {!isClosed ? (
                  <button
                    type="button"
                    className="pd-btn pd-btn-secondary pd-btn-sm"
                    onClick={() => handleCloseScholarship(sch._id || sch.id)}
                  >
                    Close
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pd-btn pd-btn-secondary pd-btn-sm"
                    onClick={() => handleReopenScholarship(sch._id || sch.id)}
                  >
                    Reopen
                  </button>
                )}
                <button
                  type="button"
                  className="pd-btn pd-btn-danger pd-btn-sm"
                  onClick={() => handleDeleteScholarship(sch._id || sch.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Create / Edit Scholarship Drawer ── */}
      {scholarshipDrawerOpen && (
        <div className="pd-drawer-overlay" onClick={() => setScholarshipDrawerOpen(false)}>
          <div className="pd-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="pd-drawer-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--pd-text)' }}>
                  {editingScholarshipId ? 'Edit Scholarship Program' : 'Create New Scholarship Scheme'}
                </h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--pd-muted)' }}>
                  Configure grant parameters, funding limits, and statutory eligibility rules.
                </span>
              </div>
              <button
                type="button"
                className="pd-btn pd-btn-secondary pd-btn-sm"
                onClick={() => setScholarshipDrawerOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="pd-drawer-body">
              <div className="pd-form-grid">
                <div className="pd-form-group">
                  <label className="pd-label">Scheme Title *</label>
                  <input
                    type="text"
                    className="pd-input"
                    value={scholarshipForm.title || ''}
                    onChange={(e) => setScholarshipForm({ ...scholarshipForm, title: e.target.value })}
                    placeholder="e.g. National Merit STEM Scholarship 2026"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="pd-form-group">
                    <label className="pd-label">Grant Amount (₹) *</label>
                    <input
                      type="text"
                      className="pd-input"
                      value={scholarshipForm.amount || ''}
                      onChange={(e) => setScholarshipForm({ ...scholarshipForm, amount: e.target.value })}
                      placeholder="75000"
                    />
                  </div>
                  <div className="pd-form-group">
                    <label className="pd-label">Beneficiary Seats</label>
                    <input
                      type="number"
                      className="pd-input"
                      value={scholarshipForm.totalSlots || ''}
                      onChange={(e) => setScholarshipForm({ ...scholarshipForm, totalSlots: e.target.value })}
                      placeholder="100"
                    />
                  </div>
                </div>

                <div className="pd-form-group">
                  <label className="pd-label">Application Deadline *</label>
                  <input
                    type="date"
                    className="pd-input"
                    value={scholarshipForm.deadline || ''}
                    onChange={(e) => setScholarshipForm({ ...scholarshipForm, deadline: e.target.value })}
                  />
                </div>

                <div className="pd-form-group">
                  <label className="pd-label">Scheme Description</label>
                  <textarea
                    className="pd-textarea"
                    rows={3}
                    value={scholarshipForm.description || ''}
                    onChange={(e) => setScholarshipForm({ ...scholarshipForm, description: e.target.value })}
                    placeholder="Mandate details, target disciplines, and application requirements."
                  />
                </div>

                <div className="pd-form-group">
                  <label className="pd-label">Eligible Degree Levels</label>
                  <div className="pd-pills-row">
                    {EDUCATION_LEVEL_OPTIONS.map((lvl) => {
                      const isSelected = (scholarshipForm.educationLevels || []).includes(lvl);
                      return (
                        <button
                          key={lvl}
                          type="button"
                          className={`pd-pill-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => toggleMultiSelectOption('educationLevels', lvl)}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pd-form-group">
                  <label className="pd-label">Eligible Domicile States</label>
                  <div className="pd-pills-row">
                    {STATE_OPTIONS.map((st) => {
                      const isSelected = (scholarshipForm.eligibleStates || []).includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          className={`pd-pill-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => toggleMultiSelectOption('eligibleStates', st)}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pd-form-group">
                  <label className="pd-label">Eligible Social Categories</label>
                  <div className="pd-pills-row">
                    {CATEGORY_OPTIONS.map((cat) => {
                      const isSelected = (scholarshipForm.eligibleCategories || []).includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          className={`pd-pill-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => toggleMultiSelectOption('eligibleCategories', cat)}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="pd-form-group">
                    <label className="pd-label">Max Family Annual Income (₹)</label>
                    <input
                      type="number"
                      className="pd-input"
                      value={scholarshipForm.incomeLimit || 250000}
                      onChange={(e) => setScholarshipForm({ ...scholarshipForm, incomeLimit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="pd-form-group">
                    <label className="pd-label">Min Qualifying Marks (%)</label>
                    <input
                      type="number"
                      className="pd-input"
                      min={0}
                      max={100}
                      value={scholarshipForm.minMarks || 75}
                      onChange={(e) => setScholarshipForm({ ...scholarshipForm, minMarks: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pd-drawer-footer">
              <button
                type="button"
                className="pd-btn pd-btn-secondary"
                onClick={() => setScholarshipDrawerOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pd-btn pd-btn-primary"
                onClick={handleSaveScholarship}
              >
                {editingScholarshipId ? 'Save Changes' : 'Publish Scholarship'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
