import React, { useState, useEffect } from 'react';
import api from '../../api.js';
import { Icons } from './StudentIcons.js';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function StudentNotificationsPage({
  notifications: initial = [],
  onUpdateNotifications = () => {},
}) {
  const [notifications, setNotifications] = useState(initial);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api
      .get('/student/notifications')
      .then((data) => {
        if (!isMounted) return;
        const list = data.notifications || (Array.isArray(data) ? data : []);
        if (list.length > 0) {
          setNotifications(list);
          if (onUpdateNotifications) onUpdateNotifications(list);
        } else {
          setNotifications(initial);
        }
      })
      .catch(() => {
        if (isMounted) setNotifications(initial);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (onUpdateNotifications) {
      onUpdateNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    }
    try {
      await api.patch('/student/notifications/read-all', {});
    } catch {
      try {
        await api.post('/student/notifications/read-all', {});
      } catch {}
    }
  };

  const markRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    if (onUpdateNotifications) {
      onUpdateNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    }
    try {
      await api.patch(`/student/notifications/${id}/read`, {});
    } catch {}
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="panel">
      <div className="panel-header-row">
        <div>
          <h2 className="panel-title">Notifications &amp; Reminders</h2>
          <p className="panel-sub">
            {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={markAllRead}
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="notif-list">
        {loading ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '30px' }}>
            Loading notifications…
          </div>
        ) : notifications.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)', padding: '40px' }}>
            No notifications at this time.
          </div>
        ) : (
          notifications.map((n) => {
            const isUnread = !n.read;
            const category = n.type || 'status';
            const iconClass =
              category === 'deadline'
                ? 'notif-icon-deadline'
                : category === 'reminder'
                ? 'notif-icon-reminder'
                : 'notif-icon-status';

            return (
              <div
                key={n._id}
                className={`notif-item ${isUnread ? 'notif-unread' : ''}`}
                onClick={() => markRead(n._id)}
              >
                <div className={`notif-icon-wrap ${iconClass}`}>
                  {Icons.bell}
                </div>
                <div className="notif-body">
                  <div className="notif-title">{n.title}</div>
                  <div className="notif-msg">{n.message || n.text}</div>
                  <div className="notif-time">
                    {n.createdAt ? formatDate(n.createdAt) : 'Recently'}
                  </div>
                </div>
                {isUnread && <span className="notif-dot" />}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
