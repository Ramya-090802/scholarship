import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { ROLE_HOME } from '../../api';
import portalLogo from '../../assets/portal-logo.png';
import './PortalChooserPage.css';

// Fallback Portals
const FALLBACK_PORTALS = [
  {
    key: 'student',
    title: 'Student Portal',
    loginPath: '/auth?portal=student',
    access: 'open',
  },
  {
    key: 'verifier',
    title: 'Verifier Portal',
    loginPath: '/auth?portal=verifier',
    access: 'approval',
  },
  {
    key: 'provider',
    title: 'Provider Portal',
    loginPath: '/auth?portal=provider',
    access: 'approval',
  },
  {
    key: 'admin',
    title: 'Superadmin Portal',
    loginPath: '/auth?portal=admin',
    access: 'invitation',
  },
];

export default function PortalChooserPage() {
  const navigate = useNavigate();
  const [portals, setPortals] = useState(FALLBACK_PORTALS);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    // 1. Fetch portal definitions from backend
    api.public.portals()
      .then((res) => {
        if (res && res.portals && res.portals.length > 0) {
          setPortals(res.portals);
        }
      })
      .catch((err) => {
        console.warn('Using fallback portal configuration:', err.message);
      });

    // 2. Check if visitor is signed in
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (token) {
      api.auth.me()
        .then((res) => {
          if (res && res.user) {
            setCurrentUser(res.user);
          }
        })
        .catch(() => {
          try {
            const stored = localStorage.getItem('user');
            if (stored) setCurrentUser(JSON.parse(stored));
          } catch {
            setCurrentUser(null);
          }
        });
    }
  }, []);

  return (
    <div className="portal-chooser-page">
      {/* Top Left: Back to Home button */}
      <Link to="/" className="portal-back-btn" aria-label="Back to home">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        <span>Back to home</span>
      </Link>

      {/* Main Content: Four Portal Chooser Cards */}
      <main className="portal-main">
        <div className="portal-logo-wrap">
          <img
            src={portalLogo}
            alt="Scholarship Navigator AI"
            className="portal-main-logo"
          />
        </div>

        <h1 className="portal-heading">
          Choose your portal
        </h1>

        <div className="portal-banners-stack" role="list">
          {portals.map((portal) => {
            const isUserOwnRole = currentUser && (
              currentUser.role === portal.key ||
              (portal.key === 'admin' && currentUser.role === 'superadmin')
            );

            const destination = isUserOwnRole
              ? (ROLE_HOME[currentUser.role] || '/dashboard')
              : `/auth?portal=${portal.key}`;

            return (
              <Link
                key={portal.key}
                to={destination}
                className={`portal-banner portal-banner-${portal.key}`}
                aria-label={`Open ${portal.title}`}
                role="listitem"
              >
                <span className={`portal-banner-title title-${portal.key}`}>
                  {portal.title}
                </span>

                <div className={`portal-arrow-circle circle-${portal.key}`} aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
