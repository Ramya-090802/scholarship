import React, { useState, useRef } from 'react';
import { Icons } from './AdminIcons.js';
import api from '../../api.js';

export default function AdminScholarshipsPage({
  scholarships = [],
  scholarshipSearch = '',
  setScholarshipSearch = () => {},
  scholarshipStatusFilter = 'all',
  setScholarshipStatusFilter = () => {},
  filteredScholarships = [],
  formatDate = (d) => d || '—',
  handleApproveScholarship = () => {},
  handleRejectScholarship = () => {},
  handleDeleteScholarship = () => {},
  showToast = () => {},
  refreshData = () => {},
}) {
  // Rule Drawer State
  const [selectedRuleScholarship, setSelectedRuleScholarship] = useState(null);

  // Import Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importRawText, setImportRawText] = useState('');
  const [importMode, setImportMode] = useState('file'); // 'file' | 'manual'
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  const displayList =
    filteredScholarships && filteredScholarships.length > 0
      ? filteredScholarships
      : scholarships.filter((s) => {
          const title = (s.title || '').toLowerCase();
          const prov = (s.provider || '').toLowerCase();
          const q = scholarshipSearch.toLowerCase();
          const matchQ = !q || title.includes(q) || prov.includes(q);
          const isAct = s.status === 'published' || s.status === 'active' || s.isActive === true;
          const matchSt =
            scholarshipStatusFilter === 'all'
              ? true
              : scholarshipStatusFilter === 'active'
              ? isAct
              : scholarshipStatusFilter === 'inactive'
              ? !isAct
              : s.status === scholarshipStatusFilter;
          return matchQ && matchSt;
        });

  const handleDownloadTemplate = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      'title,provider,amount,grantAmount,deadline,state,educationLevel,incomeLimit,minMarks,category,description\n' +
      '"National Merit Fellowship 2025","Ministry of Education",75000,75000,"2025-12-31","All India","undergraduate",250000,75,"General","Merit based assistance for higher secondary graduates"\n' +
      '"Girl Child STEM Scholarship","Infosys Foundation",50000,50000,"2025-11-30","Karnataka","undergraduate",350000,70,"OBC","Empowering women in engineering and technology fields"';
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'scholarships_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExecuteImport = async () => {
    setImportLoading(true);
    setImportError('');
    try {
      let payload = {};
      if (importMode === 'file') {
        if (!importFile) {
          setImportError('Please select a .csv or .json file to import.');
          setImportLoading(false);
          return;
        }
        const fileText = await importFile.text();
        if (importFile.name.endsWith('.json')) {
          payload = { jsonData: fileText };
        } else {
          payload = { csvData: fileText };
        }
      } else {
        if (!importRawText.trim()) {
          setImportError('Please paste CSV or JSON content.');
          setImportLoading(false);
          return;
        }
        if (importRawText.trim().startsWith('{') || importRawText.trim().startsWith('[')) {
          payload = { jsonData: importRawText.trim() };
        } else {
          payload = { csvData: importRawText.trim() };
        }
      }

      const res = await api.admin.importScholarships(payload);
      showToast(res.message || `Successfully imported ${res.count || 0} scholarships into catalog!`);
      setImportModalOpen(false);
      setImportFile(null);
      setImportRawText('');
      if (refreshData) refreshData();
    } catch (err) {
      setImportError(err.data?.error || err.message || 'Import failed. Check file format and required fields.');
    } finally {
      setImportLoading(false);
    }
  };

  return (
    <div>
      {/* ── Top Toolbar ── */}
      <div className="sadm-toolbar">
        <div className="sadm-search-wrap">
          <span className="sadm-search-icon">{Icons.search || '🔍'}</span>
          <input
            type="text"
            className="sadm-input"
            placeholder="Search scholarships by title or provider..."
            value={scholarshipSearch}
            onChange={(e) => setScholarshipSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="sadm-select"
            value={scholarshipStatusFilter}
            onChange={(e) => setScholarshipStatusFilter(e.target.value)}
          >
            <option value="all">All Catalogs ({scholarships.length})</option>
            <option value="active">Active Catalog</option>
            <option value="inactive">Inactive / Draft</option>
          </select>

          <button
            type="button"
            className="sadm-btn sadm-btn-secondary sadm-btn-sm"
            onClick={handleDownloadTemplate}
          >
            {Icons.download || '📥'}
            <span>Download Template</span>
          </button>

          <button
            type="button"
            className="sadm-btn sadm-btn-primary sadm-btn-sm"
            onClick={() => {
              setImportModalOpen(true);
              setImportError('');
            }}
          >
            {Icons.plus || '＋'}
            <span>Ingest / Import Catalog</span>
          </button>
        </div>
      </div>

      {/* ── Scholarships Catalog Table ── */}
      <div className="sadm-table-container">
        <table className="sadm-table">
          <thead>
            <tr>
              <th>Scheme Title</th>
              <th>Provider / Sponsor</th>
              <th>Grant Value</th>
              <th>Application Deadline</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {displayList.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sadm-muted)' }}>
                  No scholarships found matching current filter criteria.
                </td>
              </tr>
            ) : (
              displayList.map((sch) => {
                const isActive = sch.status === 'published' || sch.status === 'active' || sch.isActive === true;
                return (
                  <tr key={sch._id || sch.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--sadm-text)' }}>{sch.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--sadm-muted)', marginTop: '0.15rem' }}>
                        Applicants: {sch.applicants || sch.applicationsCount || 0} enrolled
                      </div>
                    </td>
                    <td style={{ color: 'var(--sadm-muted)' }}>{sch.provider || 'Verified Organization'}</td>
                    <td style={{ fontWeight: 700, color: '#15803d' }}>{sch.amount || 'Variable Grant'}</td>
                    <td style={{ fontSize: '0.85rem' }}>{formatDate(sch.deadline)}</td>
                    <td>
                      <span className={`sadm-badge ${isActive ? 'sadm-badge-active' : 'sadm-badge-inactive'}`}>
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                          onClick={() => setSelectedRuleScholarship(sch)}
                        >
                          Rules
                        </button>
                        {isActive ? (
                          <button
                            type="button"
                            className="sadm-btn sadm-btn-danger sadm-btn-sm"
                            onClick={() => handleRejectScholarship(sch._id || sch.id)}
                          >
                            Unpublish
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="sadm-btn sadm-btn-success sadm-btn-sm"
                            onClick={() => handleApproveScholarship(sch._id || sch.id)}
                          >
                            Publish
                          </button>
                        )}
                        <button
                          type="button"
                          className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                          style={{ color: '#ef4444', borderColor: '#fca5a5' }}
                          onClick={() => handleDeleteScholarship(sch._id || sch.id)}
                          title="Delete scholarship"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Ingest / Import Modal ── */}
      {importModalOpen && (
        <div className="sadm-modal-overlay" onClick={() => setImportModalOpen(false)}>
          <div className="sadm-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="sadm-modal-header">
              <h3 className="sadm-modal-title">Bulk Ingest Scholarships</h3>
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setImportModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="sadm-modal-body">
              {importError && (
                <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', padding: '0.75rem', borderRadius: 8, color: '#991b1b', marginBottom: '1rem', fontSize: '0.85rem' }}>
                  {importError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  className={`sadm-btn sadm-btn-sm ${importMode === 'file' ? 'sadm-btn-primary' : 'sadm-btn-secondary'}`}
                  onClick={() => setImportMode('file')}
                >
                  Upload File (.csv / .json)
                </button>
                <button
                  type="button"
                  className={`sadm-btn sadm-btn-sm ${importMode === 'manual' ? 'sadm-btn-primary' : 'sadm-btn-secondary'}`}
                  onClick={() => setImportMode('manual')}
                >
                  Paste Raw Data
                </button>
              </div>

              {importMode === 'file' ? (
                <div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".csv, application/json, text/csv"
                    style={{ display: 'none' }}
                    onChange={(e) => setImportFile(e.target.files[0] || null)}
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: '2px dashed var(--sadm-border)',
                      borderRadius: 10,
                      padding: '2rem 1rem',
                      textAlign: 'center',
                      cursor: 'pointer',
                      background: '#f8fafc',
                    }}
                  >
                    <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>📂</div>
                    <div style={{ fontWeight: 600, color: 'var(--sadm-text)' }}>
                      {importFile ? importFile.name : 'Click to select CSV or JSON file'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--sadm-muted)', marginTop: '0.25rem' }}>
                      CSV must match standard schema headers. Max 10MB.
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <textarea
                    className="sadm-input"
                    rows={8}
                    style={{ fontFamily: 'monospace', fontSize: '0.82rem', width: '100%' }}
                    placeholder="title,provider,amount,grantAmount,deadline,state,educationLevel,incomeLimit,minMarks,category,description"
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="sadm-modal-footer">
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setImportModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sadm-btn sadm-btn-primary sadm-btn-sm"
                disabled={importLoading}
                onClick={handleExecuteImport}
              >
                {importLoading ? 'Processing Ingestion…' : 'Start Ingestion Pipeline'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rule Criteria Drawer ── */}
      {selectedRuleScholarship && (
        <div className="sadm-modal-overlay" onClick={() => setSelectedRuleScholarship(null)}>
          <div
            className="sadm-drawer"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '480px', width: '100%', right: 0, position: 'fixed', top: 0, bottom: 0 }}
          >
            <div className="sadm-drawer-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Statutory Rule Matrix</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--sadm-muted)' }}>
                  {selectedRuleScholarship.title}
                </span>
              </div>
              <button
                type="button"
                className="sadm-btn sadm-btn-secondary sadm-btn-sm"
                onClick={() => setSelectedRuleScholarship(null)}
              >
                ✕
              </button>
            </div>

            <div className="sadm-drawer-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Annual Family Income Limit
                  </span>
                  <p style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--sadm-text)', margin: '0.2rem 0 0' }}>
                    {selectedRuleScholarship.incomeLimit ? `≤ ₹${Number(selectedRuleScholarship.incomeLimit).toLocaleString('en-IN')}` : '≤ ₹2,50,000 / year'}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Minimum Qualifying Marks
                  </span>
                  <p style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--sadm-text)', margin: '0.2rem 0 0' }}>
                    {selectedRuleScholarship.minMarks ? `≥ ${selectedRuleScholarship.minMarks}%` : '≥ 75% in qualifying degree'}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Eligible Education Levels
                  </span>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--sadm-text)', margin: '0.2rem 0 0' }}>
                    {Array.isArray(selectedRuleScholarship.educationLevels)
                      ? selectedRuleScholarship.educationLevels.join(', ')
                      : 'Undergraduate, Diploma'}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Eligible Reservation Categories
                  </span>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--sadm-text)', margin: '0.2rem 0 0' }}>
                    {Array.isArray(selectedRuleScholarship.eligibleCategories)
                      ? selectedRuleScholarship.eligibleCategories.join(', ')
                      : 'General, OBC, SC, ST, EWS'}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--sadm-muted)', textTransform: 'uppercase' }}>
                    Eligible Domicile States
                  </span>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--sadm-text)', margin: '0.2rem 0 0' }}>
                    {Array.isArray(selectedRuleScholarship.eligibleStates)
                      ? selectedRuleScholarship.eligibleStates.join(', ')
                      : 'All India'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
