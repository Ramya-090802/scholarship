import React, { useState, useEffect, useCallback } from 'react';
import api from '../../api.js';
import { Icons } from './VerifierIcons.js';
import VerifierQueuePage from './VerifierQueuePage.js';
import DocumentReviewerPage from './DocumentReviewerPage.js';
import VerifierHistoryPage from './VerifierHistoryPage.js';
import VerifierSettingsPage from './VerifierSettingsPage.js';

export default function VerifierDashboard() {
  const [activeNav, setActiveNav] = useState('queue');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Queue Data
  const [queue, setQueue] = useState([]);
  const [reviewedToday, setReviewedToday] = useState([]);
  const [doneTodayCount, setDoneTodayCount] = useState(0);
  const [statsPendingCount, setStatsPendingCount] = useState(0);
  const [weeklyStats, setWeeklyStats] = useState({
    totalReviewed: 0,
    approvalRate: '100%',
    reuploadRequests: 0,
    rejections: 0,
  });
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [avgReviewTime, setAvgReviewTime] = useState('—');
  const [rejectionCode, setRejectionCode] = useState('illegible');

  // Active Review State
  const [activeApp, setActiveApp] = useState(null);
  const [activeDocIndex, setActiveDocIndex] = useState(0);

  // Rejection / Re-upload Prompt State
  const [actionPromptType, setActionPromptType] = useState(null);
  const [actionReason, setActionReason] = useState('');

  // Verifier Profile / Settings State
  const [verifierSettings, setVerifierSettings] = useState({
    name: 'Verifier Officer',
    department: 'Central Verification Cell — Higher Education',
    email: '',
    confidenceThreshold: 75,
    autoAdvance: true,
  });
  const [settingsNotice, setSettingsNotice] = useState(false);

  // ─── API Integrations ───────────────────────────────────────────────────────
  const fetchQueueAndStats = useCallback(async () => {
    setLoadingQueue(true);
    setQueueError('');
    try {
      // 1. Fetch real verification queue from backend
      const data = await api.verification.queue().catch(() => null);
      const rawDocs = data?.items || (Array.isArray(data) ? data : []);

      const mapped = rawDocs.map((doc) => {
        const studentName = doc.studentName || doc.userId?.name || 'Applicant';
        const scholarshipTitle = doc.scholarshipTitle || 'Scholarship Scheme';
        const originalName = doc.originalName || `${(doc.type || 'Document').replace(/_/g, ' ')}.pdf`;
        const docType = (doc.type || 'Verification Document').replace(/_/g, ' ');

        let extractedFields = [];
        if (doc.documents?.[0]?.extractedFields) {
          extractedFields = doc.documents[0].extractedFields;
        } else if (doc.extractedValues && typeof doc.extractedValues === 'object') {
          extractedFields = Object.entries(doc.extractedValues).map(([k, v]) => {
            const conf = doc.fieldConfidence?.[k] ?? doc.confidence ?? 94;
            const isLow = conf < (verifierSettings.confidenceThreshold || 75);
            return {
              label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
              value: String(v),
              confidence: conf,
              isLow,
              warning: isLow ? 'Low confidence extraction. Cross-verify with certificate.' : undefined,
            };
          });
        }

        return {
          id: String(doc._id || doc.id),
          studentName,
          scholarshipTitle,
          urgency: doc.urgency || 'normal',
          timeInQueue: doc.timeInQueue || '10m',
          documents: doc.documents || [
            {
              id: String(doc._id || doc.id),
              name: originalName,
              type: docType,
              confidence: doc.confidence || 94,
              extractedFields,
            },
          ],
        };
      });

      // Pure authentic queue from backend database - NO fake fallback
      setQueue(mapped);

      // 2. Fetch real queue stats
      const stats = await api.verification.stats().catch(() => null);
      if (stats) {
        setDoneTodayCount(stats.reviewedToday ?? stats.doneTodayCount ?? 0);
        setStatsPendingCount(stats.pendingCount ?? stats.pendingInQueue ?? mapped.length);
        if (stats.avgReviewTime) {
          setAvgReviewTime(stats.avgReviewTime);
        } else if (stats.avgReviewMinutes) {
          setAvgReviewTime(`${stats.avgReviewMinutes}m`);
        } else {
          setAvgReviewTime('—');
        }
        if (stats.weeklyStats) {
          setWeeklyStats(stats.weeklyStats);
        }
      }
    } catch (err) {
      setQueueError(err.message || 'Failed to connect to verification queue.');
    } finally {
      setLoadingQueue(false);
    }
  }, [verifierSettings.confidenceThreshold]);

  // Fetch real reviewed history from backend
  const fetchHistory = useCallback(async () => {
    try {
      const data = await api.verification.myWork().catch(() => null);
      const items = data?.items || (Array.isArray(data) ? data : []);
      setReviewedToday(items);
      if (data?.doneTodayCount !== undefined) {
        setDoneTodayCount(data.doneTodayCount);
      }
    } catch (err) {
      console.error('Failed to fetch review history:', err);
    }
  }, []);

  // Fetch verifier preferences from backend
  const fetchPreferences = useCallback(async () => {
    try {
      const data = await api.verification.preferences().catch(() => null);
      if (data?.preferences) {
        setVerifierSettings(data.preferences);
      } else {
        const localUser = JSON.parse(localStorage.getItem('user') || '{}');
        if (localUser.name) {
          setVerifierSettings((prev) => ({
            ...prev,
            name: localUser.name,
            email: localUser.email || '',
          }));
        }
      }
    } catch (err) {
      console.error('Failed to fetch preferences:', err);
    }
  }, []);

  useEffect(() => {
    fetchQueueAndStats();
    fetchHistory();
    fetchPreferences();
  }, [fetchQueueAndStats, fetchHistory, fetchPreferences]);

  const startReview = (app) => {
    setActiveApp(app);
    setActiveDocIndex(0);
    setActiveNav('review');
  };

  const closeReview = () => {
    setActiveApp(null);
    setActiveNav('queue');
  };

  const handleApprove = async () => {
    if (!activeApp) return;
    const currentDoc = activeApp.documents?.[activeDocIndex];
    setActionLoading(true);
    setActionError('');
    try {
      if (currentDoc?.id) {
        await api.verification.review(currentDoc.id, {
          decision: 'approved',
          confidenceScore: currentDoc.confidence || 95,
          notes: 'Statutory certificate details verified and approved.',
        });
      }

      // Refresh real queue, stats, and history from backend
      await Promise.all([fetchQueueAndStats(), fetchHistory()]);

      // Handle auto-advance
      const remainingQueue = queue.filter((a) => a.id !== activeApp.id);
      if (verifierSettings.autoAdvance && remainingQueue.length > 0) {
        setActiveApp(remainingQueue[0]);
        setActiveDocIndex(0);
      } else {
        closeReview();
      }
    } catch (err) {
      setActionError(err.message || 'Approval failed');
    } finally {
      setActionLoading(false);
    }
  };

  const openPrompt = (type) => {
    setActionPromptType(type);
    setActionReason('');
  };

  const closePrompt = () => {
    setActionPromptType(null);
    setActionReason('');
  };

  const submitPromptAction = async () => {
    if (!activeApp || !actionPromptType) return;
    const currentDoc = activeApp.documents?.[activeDocIndex];
    setActionLoading(true);
    try {
      if (actionPromptType === 'reupload') {
        if (currentDoc?.id) {
          await api.verification.review(currentDoc.id, {
            decision: 'reupload_requested',
            notes: actionReason,
            reasonNote: actionReason,
          });
        }
      } else if (actionPromptType === 'reject') {
        if (currentDoc?.id) {
          await api.verification.review(currentDoc.id, {
            decision: 'rejected',
            rejectionCategory: rejectionCode,
            reasonCode: rejectionCode,
            notes: actionReason,
            reasonNote: actionReason,
          });
        }
      } else if (actionPromptType === 'flag') {
        if (currentDoc?.id) {
          await api.verification.flag(currentDoc.id, actionReason);
        }
      }

      // Refresh real queue, stats, and history from backend
      await Promise.all([fetchQueueAndStats(), fetchHistory()]);

      closePrompt();
      const remainingQueue = queue.filter((a) => a.id !== activeApp.id);
      if (verifierSettings.autoAdvance && remainingQueue.length > 0) {
        setActiveApp(remainingQueue[0]);
        setActiveDocIndex(0);
      } else {
        closeReview();
      }
    } catch (err) {
      setActionError(err.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await api.verification.updatePreferences(verifierSettings);
      if (res?.preferences) {
        setVerifierSettings(res.preferences);
      }
      setSettingsNotice(true);
      setTimeout(() => setSettingsNotice(false), 3000);
    } catch (err) {
      console.error('Failed to save settings:', err);
      setSettingsNotice(true);
      setTimeout(() => setSettingsNotice(false), 3000);
    }
  };

  const navItems = [
    { id: 'queue', label: 'Work Queue', icon: Icons.queue, badge: queue.length },
    { id: 'mywork', label: 'Reviewed Today', icon: Icons.mywork, badge: reviewedToday.length },
    { id: 'settings', label: 'Preferences', icon: Icons.settings },
  ];

  return (
    <div className="verifier-dashboard-root">
      {/* ── Left Sidebar (240px Fixed) ── */}
      <aside className={`vd-sidebar ${mobileMenuOpen ? 'vd-sidebar-open' : ''}`}>
        <div className="vd-sidebar-header">
          <div className="vd-logo-brand">
            <div className="vd-logo-title">
              Scholarship <span>Verifier</span>
            </div>
            <span className="vd-logo-tag">Credential Verification Station</span>
          </div>
        </div>

        <nav className="vd-sidebar-nav">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`vd-nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setActiveNav(item.id);
                  if (activeApp && item.id !== 'review') closeReview();
                  setMobileMenuOpen(false);
                  if (item.id === 'mywork') fetchHistory();
                  if (item.id === 'queue') fetchQueueAndStats();
                }}
              >
                <span className="vd-nav-icon">{item.icon}</span>
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="vd-nav-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="vd-sidebar-footer">
          <div className="vd-user-info-row">
            <div className="vd-user-avatar">
              {(verifierSettings.name || 'VO').slice(0, 2).toUpperCase()}
            </div>
            <div className="vd-user-details">
              <span className="vd-user-name">{verifierSettings.name}</span>
              <span className="vd-role-badge">Verifier</span>
            </div>
          </div>
          <button
            type="button"
            className="vd-signout-btn"
            onClick={() => {
              localStorage.removeItem('token');
              localStorage.removeItem('user');
              window.location.href = '/auth';
            }}
          >
            {Icons.signout}
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ── Mobile Overlay ── */}
      {mobileMenuOpen && (
        <div
          className="vd-sidebar-overlay"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ── Main Content Area ── */}
      <div className="vd-main-wrap">
        {/* Mobile Topbar */}
        <div className="vd-mobile-topbar">
          <button
            type="button"
            className="vd-hamburger-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {Icons.menu}
          </button>
          <div className="vd-logo-title">
            Scholarship <span>Verifier</span>
          </div>
        </div>

        {/* Content */}
        <main className="vd-content">
          {activeNav === 'queue' && (
            <VerifierQueuePage
              queue={queue}
              loadingQueue={loadingQueue}
              queueError={queueError}
              statsPendingCount={statsPendingCount}
              doneTodayCount={doneTodayCount}
              weeklyStats={weeklyStats}
              avgReviewTime={avgReviewTime}
              startReview={startReview}
              fetchQueueAndStats={fetchQueueAndStats}
            />
          )}

          {activeNav === 'review' && activeApp && (
            <DocumentReviewerPage
              activeApp={activeApp}
              activeDocIndex={activeDocIndex}
              setActiveDocIndex={setActiveDocIndex}
              closeReview={closeReview}
              handleApprove={handleApprove}
              openPrompt={openPrompt}
              actionPromptType={actionPromptType}
              closePrompt={closePrompt}
              submitPromptAction={submitPromptAction}
              actionReason={actionReason}
              setActionReason={setActionReason}
              rejectionCode={rejectionCode}
              setRejectionCode={setRejectionCode}
              actionLoading={actionLoading}
              actionError={actionError}
            />
          )}

          {activeNav === 'mywork' && (
            <VerifierHistoryPage
              reviewedToday={reviewedToday}
              doneTodayCount={doneTodayCount}
            />
          )}

          {activeNav === 'settings' && (
            <VerifierSettingsPage
              verifierSettings={verifierSettings}
              setVerifierSettings={setVerifierSettings}
              handleSaveSettings={handleSaveSettings}
              settingsNotice={settingsNotice}
            />
          )}
        </main>
      </div>
    </div>
  );
}
