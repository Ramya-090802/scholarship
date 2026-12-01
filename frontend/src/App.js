import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { ROLE_HOME } from './api';
import './App.css';

// Lazy-loaded application pages organized by Portal
const LandingPage = lazy(() => import('./portals/landing/LandingPage'));
const PortalChooserPage = lazy(() => import('./portals/auth/PortalChooserPage'));
const AuthPage = lazy(() => import('./portals/auth/AuthPage'));
const OnboardingPage = lazy(() => import('./portals/student/OnboardingPage'));
const StudentDashboard = lazy(() => import('./portals/student/StudentDashboard'));
const ProviderDashboard = lazy(() => import('./portals/provider/ProviderDashboard'));
const VerifierDashboard = lazy(() => import('./portals/verifier/VerifierDashboard'));
const SuperAdminDashboard = lazy(() => import('./portals/admin/SuperAdminDashboard'));

// ProtectedRoute: verifies token and optional requiredRole
export function ProtectedRoute({ requiredRole, children }) {
  const token = localStorage.getItem('token');
  const location = useLocation();

  if (!token) {
    return <Navigate to={`/auth?callbackUrl=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (requiredRole) {
    let user = null;
    try {
      const stored = localStorage.getItem('user');
      user = stored ? JSON.parse(stored) : null;
    } catch {
      user = null;
    }

    if (user && user.role) {
      const roles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
      const hasAccess = roles.some((r) => {
        if (r === 'admin') return user.role === 'admin' || user.role === 'superadmin';
        return user.role === r;
      });

      if (!hasAccess) {
        const fallback = ROLE_HOME[user.role] || '/dashboard';
        return <Navigate to={fallback} replace />;
      }
    }
  }

  return children ? children : <Outlet />;
}

// Dedicated Logout route component
function Logout() {
  const navigate = useNavigate();

  React.useEffect(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.clear();
    navigate('/auth', { replace: true });
  }, [navigate]);

  return null;
}

// Main App component with router
export default function App() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100vh',
            fontFamily: 'Instrument Sans, sans-serif',
            color: '#1f4fd8',
          }}
        >
          Loading...
        </div>
      }
    >
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/choose-portal" element={<PortalChooserPage />} />
        <Route path="/get-started" element={<PortalChooserPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/auth.html" element={<Navigate to="/auth" replace />} />
        <Route path="/logout" element={<Logout />} />

        {/* Protected Student Routes */}
        <Route element={<ProtectedRoute requiredRole="student" />}>
          <Route path="/dashboard" element={<StudentDashboard />} />
          <Route path="/dashboard/*" element={<StudentDashboard />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
        </Route>

        {/* Protected Provider Route */}
        <Route element={<ProtectedRoute requiredRole="provider" />}>
          <Route path="/provider" element={<ProviderDashboard />} />
        </Route>

        {/* Protected Verifier Route */}
        <Route element={<ProtectedRoute requiredRole="verifier" />}>
          <Route path="/verifier" element={<VerifierDashboard />} />
        </Route>

        {/* Protected Admin Routes */}
        <Route element={<ProtectedRoute requiredRole={['admin', 'superadmin']} />}>
          <Route path="/admin" element={<SuperAdminDashboard />} />
        </Route>

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    </Suspense>
  );
}
