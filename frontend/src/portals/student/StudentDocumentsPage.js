import React, { useState, useEffect, useRef } from 'react';
import api, { getBaseUrl } from '../../api.js';
import { Icons, StatusBadge } from './StudentIcons.js';

export default function StudentDocumentsPage() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [notification, setNotification] = useState(null);
  const fileRef = useRef();

  const fetchDocs = async () => {
    try {
      const data = await api.get('/student/documents');
      const list = data.documents || (Array.isArray(data) ? data : []);
      setDocs(list);
    } catch {
      try {
        const altData = await api.get('/documents');
        setDocs(altData.documents || []);
      } catch {
        setDocs([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const uploadFile = async (file) => {
    const validExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
    const fileName = file.name || '';
    const fileExt = fileName.includes('.')
      ? fileName.substring(fileName.lastIndexOf('.')).toLowerCase()
      : '';

    if (!validExtensions.includes(fileExt)) {
      setNotification({
        type: 'error',
        message: `File "${fileName}" cannot be uploaded. Supported formats are PDF, JPG, and PNG only.`,
      });
      return null;
    }

    const minSize = 1024;
    const maxSize = 5 * 1024 * 1024;

    if (file.size < minSize || file.size > maxSize) {
      setNotification({
        type: 'error',
        message: `File size must be between 1 KB and 5 MB.`,
      });
      return null;
    }

    const tempId = `temp_${Date.now()}`;
    const tempDoc = {
      _id: tempId,
      name: file.name,
      originalName: file.name,
      uploadedAt: new Date().toISOString(),
      status: 'uploading',
    };
    setDocs((prev) => [tempDoc, ...prev]);

    try {
      const fd = new FormData();
      fd.append('file', file);

      const fname = file.name.toLowerCase();
      let typeHint = 'other';
      if (fname.includes('10th') || fname.includes('class10')) typeHint = 'marksheet_10';
      else if (fname.includes('12th') || fname.includes('class12')) typeHint = 'marksheet_12';
      else if (fname.includes('marksheet') || fname.includes('grade')) typeHint = 'marksheet';
      else if (fname.includes('income') || fname.includes('salary')) typeHint = 'income_certificate';
      else if (fname.includes('caste')) typeHint = 'caste_certificate';
      else if (fname.includes('aadhaar')) typeHint = 'aadhaar';
      else if (fname.includes('bonafide')) typeHint = 'bonafide';
      else if (fname.includes('bank') || fname.includes('passbook')) typeHint = 'bank_proof';
      else if (fname.includes('college')) typeHint = 'college_id';
      else if (fname.includes('id')) typeHint = 'id_proof';

      fd.append('type', typeHint);

      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${getBaseUrl()}/student/documents/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const data = await res.json();
      if (res.ok && (data.document || data.ok)) {
        const savedDoc = data.document || {
          _id: tempId,
          name: file.name,
          originalName: file.name,
          uploadedAt: new Date().toISOString(),
          status: 'pending',
        };
        setDocs((prev) => prev.map((d) => (d._id === tempId ? savedDoc : d)));
        setNotification({
          type: 'success',
          message: `"${file.name}" uploaded successfully.`,
        });
        return savedDoc;
      } else {
        setNotification({
          type: 'error',
          message: data.message || 'Upload failed.',
        });
        setDocs((prev) => prev.filter((d) => d._id !== tempId));
        return null;
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: err.message || 'Network error during upload.',
      });
      setDocs((prev) => prev.filter((d) => d._id !== tempId));
      return null;
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/student/documents/${id}`);
      setDocs((prev) => prev.filter((d) => d._id !== id));
      setNotification({
        type: 'success',
        message: 'Document deleted successfully.',
      });
    } catch (err) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to delete document.',
      });
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setDragging(false);
    const files = [...e.dataTransfer.files];
    for (const f of files) await uploadFile(f);
    fetchDocs();
  };

  const handleFiles = async (e) => {
    const files = [...e.target.files];
    for (const f of files) await uploadFile(f);
    e.target.value = '';
    fetchDocs();
  };

  return (
    <div className="panel">
      <div>
        <h2 className="panel-title">Document Repository</h2>
        <p className="panel-sub">
          Upload certificates for OCR verification, automated eligibility matching, and application vaults.
        </p>
      </div>

      {notification && (
        <div
          className="card"
          style={{
            padding: '12px 18px',
            backgroundColor: notification.type === 'error' ? 'var(--color-red-bg)' : 'var(--color-green-bg)',
            color: notification.type === 'error' ? 'var(--color-red)' : 'var(--color-green)',
            borderColor: notification.type === 'error' ? '#fca5a5' : '#86efac',
            fontWeight: 500,
            fontSize: '0.88rem',
          }}
        >
          {notification.message}
        </div>
      )}

      {/* Upload Zone */}
      <div
        className={`upload-zone ${dragging ? 'upload-zone-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileRef.current?.click()}
      >
        <span className="upload-icon">{Icons.upload}</span>
        <div className="upload-text">
          Drag &amp; drop files here or <span className="upload-link">browse</span>
        </div>
        <div className="upload-hint">Supported formats: PDF, JPG, PNG (Max 5 MB each)</div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png"
          style={{ display: 'none' }}
          onChange={handleFiles}
        />
      </div>

      {/* Documents List */}
      <div>
        <h3 className="section-heading">Uploaded Documents ({docs.length})</h3>
        <div className="doc-list" style={{ marginTop: '12px' }}>
          {loading ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '30px' }}>
              Loading documents…
            </div>
          ) : docs.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '40px' }}>
              No documents uploaded yet.
            </div>
          ) : (
            docs.map((doc) => (
              <div key={doc._id} className="doc-row">
                <div className="doc-info">
                  <span className="doc-name">{doc.originalName || doc.name}</span>
                  <span className="doc-date">
                    Uploaded on {doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('en-IN') : 'Recent'}
                  </span>
                </div>
                <div className="doc-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <StatusBadge status={doc.status || 'uploaded'} />
                  {doc._id && !doc._id.startsWith('temp_') && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: '3px 8px', fontSize: '0.78rem', color: '#dc2626', borderColor: '#fca5a5' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(doc._id);
                      }}
                      title="Delete document"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
