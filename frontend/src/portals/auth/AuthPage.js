import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api, { ROLE_HOME } from '../../api';
import { env } from '../../config/env';
import AccessRequestModal from './AccessRequestModal';
import PortalHeroIllustration from './PortalHeroIllustration';
import '../../App.css';

// Inline SVG logo icon
const LogoIcon = () => (
  <svg width="34" height="34" viewBox="0 0 128 128" aria-hidden="true">
    <rect width="128" height="128" rx="28" fill="#1F4FD8" />
    <path d="M38 62v20c0 9 12 15 26 15s26-6 26-15V62L64 76z" fill="#fff" fillOpacity=".82" />
    <path d="M64 24 114 49 64 74 14 49z" fill="#fff" />
    <path d="M51 49l10 9 17-17" fill="none" stroke="#1F4FD8" strokeWidth="7" strokeLinecap="round" />
    <path d="M110 51v30" stroke="#F2B53D" strokeWidth="5" strokeLinecap="round" />
    <circle cx="110" cy="87" r="7" fill="#F2B53D" />
  </svg>
);

// Eye / eye-off icons for password toggle
const EyeOn = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeOff = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M17.9 17.9A11 11 0 0 1 12 20C5 20 1 12 1 12a18 18 0 0 1 3.1-4.1M9.9 4.2A9.3 9.3 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.1 3.1M1 1l22 22" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export default function AuthPage() {
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const rawPortal = searchParams.get('portal')?.toLowerCase();
  const validPortals = ['student', 'verifier', 'provider', 'admin'];
  const currentPortal = validPortals.includes(rawPortal) ? rawPortal : 'student';

  const portalConfig = {
    student: {
      name: 'Student Portal',
      accent: '#1F4FD8',
      gradient: 'linear-gradient(135deg, #1F4FD8 0%, #153fa8 100%)',
      panelGradient: 'linear-gradient(160deg, #1d4ed8 0%, #0d2f8c 100%)',
      bg: '#DCE8FB',
      text: '#12213b',
      badge: 'Official Rule-Based Matching',
      tagline: 'Find scholarships you actually qualify for — with clause-by-clause eligibility explanations from official published rules.',
      emailPlaceholder: 'student@university.edu',
      stats: [
        { n: '500+', l: 'Scholarships' },
        { n: '12', l: 'Steps to apply' },
        { n: '100%', l: 'Rule-based' },
      ],
    },
    verifier: {
      name: 'Verifier Portal',
      accent: '#0F9D74',
      gradient: 'linear-gradient(135deg, #0F9D74 0%, #086b4f 100%)',
      panelGradient: 'linear-gradient(160deg, #0d7a5b 0%, #064030 100%)',
      bg: '#E3F7EF',
      text: '#074e38',
      badge: 'Institutional Verification Cell',
      tagline: 'Verify certificates and academic transcripts with instant OCR confidence scores, tamper-evident logs, and multi-stage compliance checks.',
      emailPlaceholder: 'verifier@cell.gov.in',
      stats: [
        { n: '100%', l: 'Tamper-evident' },
        { n: '98%+', l: 'OCR accuracy' },
        { n: 'Instant', l: 'Multi-stage audit' },
      ],
    },
    provider: {
      name: 'Provider Portal',
      accent: '#EA580C',
      gradient: 'linear-gradient(135deg, #EA580C 0%, #c2410c 100%)',
      panelGradient: 'linear-gradient(160deg, #c2410c 0%, #681f03 100%)',
      bg: '#FDEBD8',
      text: '#451a03',
      badge: 'Scholarship Grants & Direct Disbursement',
      tagline: 'Publish grants, configure rule criteria, evaluate verified applicant pools, and manage direct benefit disbursements seamlessly.',
      emailPlaceholder: 'grants@foundation.org',
      stats: [
        { n: '₹50Cr+', l: 'Grants disbursed' },
        { n: '100%', l: 'Direct Benefit' },
        { n: 'Zero', l: 'Disqualification errors' },
      ],
    },
    admin: {
      name: 'Superadmin Portal',
      accent: '#5B3FD6',
      gradient: 'linear-gradient(135deg, #5B3FD6 0%, #4338ca 100%)',
      panelGradient: 'linear-gradient(160deg, #4f46e5 0%, #231d68 100%)',
      bg: '#E9E2FA',
      text: '#271457',
      badge: 'System Governance & Central Administration',
      tagline: 'Centralized governance, multi-portal security controls, role-based access delegation, and cryptographic audit transparency.',
      emailPlaceholder: 'admin@system.gov.in',
      stats: [
        { n: '4', l: 'Unified portals' },
        { n: '256-bit', l: 'SHA audit chain' },
        { n: '99.9%', l: 'System uptime' },
      ],
    },
  }[currentPortal];

  // Available tabs per portal
  const portalTabs = {
    student: [
      { key: 'register', label: 'Register' },
      { key: 'signin', label: 'Sign in' },
    ],
    provider: [
      { key: 'request', label: 'Request access' },
      { key: 'signin', label: 'Sign in' },
    ],
    verifier: [
      { key: 'request', label: 'Request access' },
      { key: 'signin', label: 'Sign in' },
    ],
    admin: [
      { key: 'signin', label: 'Sign in' },
    ],
  }[currentPortal];

  const [mode, setMode] = useState(() => {
    if (typeof window === 'undefined') return 'register';
    const p = new URLSearchParams(window.location.search);
    if (currentPortal === 'admin') return 'signin';
    if (p.get('tab')?.toLowerCase() === 'signin' || p.get('logout') === '1' || p.get('logout') === 'true') {
      return 'signin';
    }
    return currentPortal === 'student' ? 'register' : 'request';
  });

  const headingRef = useRef(null);
  const tabRefs = useRef([]);
  const [wrongPortalInfo, setWrongPortalInfo] = useState(null);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [msg, setMsg] = useState(() => {
    if (typeof window === 'undefined') return { text: '', type: '' };
    const p = new URLSearchParams(window.location.search);
    if (p.get('logout') === '1' || p.get('logout') === 'true') {
      return { text: 'You have been logged out.', type: 'ok' };
    }
    if (p.get('token')) {
      return { text: 'Signed in with Google! Redirecting…', type: 'ok' };
    }
    const err = p.get('error');
    if (err) {
      const errorMessages = {
        cancelled: 'Google sign-in was cancelled. Try again or use email.',
        state_missing: 'Sign-in session expired. Please try again.',
        state_invalid: 'Sign-in session expired. Please try again.',
        state_mismatch: 'Security check failed. Please try again.',
        token_exchange: 'Could not complete Google sign-in. Please try again.',
        email_not_verified: 'Your Google account email is not verified.',
        server_error: 'A server error occurred. Please try again.',
        oauth_not_configured:
          'Google sign-in needs setup: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env from Google Cloud Console.',
      };
      return { text: errorMessages[err] || 'Google sign-in failed. Please try again.', type: 'err' };
    }
    return { text: '', type: '' };
  });

  // Login & Student Register form state
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const navigate = useNavigate();

  // Reset password token from email link
  const resetToken = searchParams.get('resetToken');
  const [resetForm, setResetForm] = useState({ password: '', confirmPassword: '' });
  const [resetLoading, setResetLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);
  const [showResetConfirmPw, setShowResetConfirmPw] = useState(false);

  // Request Access form state (Provider & Verifier first tab)
  const [reqForm, setReqForm] = useState({
    name: '',
    email: '',
    organization: '',
    position: '',
    message: '',
    consent: true,
    website: '', // honeypot
  });
  const [reqSubmitted, setReqSubmitted] = useState(false);
  const [reqLoading, setReqLoading] = useState(false);
  const [reqMsg, setReqMsg] = useState({ text: '', type: '' });

  // ── Two-step Access Request states (Verifier & Provider) ──
  const [reqStep, setReqStep] = useState(() => {
    if (typeof window === 'undefined') return 1;
    const p = new URLSearchParams(window.location.search);
    return p.get('step') === '2' ? 2 : 1;
  });
  const [reqOtpSent, setReqOtpSent] = useState(false);
  const [reqOtpVerified, setReqOtpVerified] = useState(false);
  const [reqVerificationToken, setReqVerificationToken] = useState('');
  const [reqOtpSending, setReqOtpSending] = useState(false);
  const [reqOtpVerifying, setReqOtpVerifying] = useState(false);
  const [reqCooldown, setReqCooldown] = useState(0);
  const [reqOtpDigits, setReqOtpDigits] = useState(['', '', '', '', '', '']);
  const reqOtpRefs = useRef([]);
  const [reqPassword, setReqPassword] = useState('');
  const [showReqPw, setShowReqPw] = useState(false);

  // Cooldown countdown timer for Access Request OTP
  useEffect(() => {
    if (reqCooldown <= 0) return;
    const timer = setInterval(() => {
      setReqCooldown((c) => {
        if (c <= 1) {
          clearInterval(timer);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [reqCooldown]);

  const isReqPasswordValid = (pw, email) => {
    if (!pw || pw.length < 8 || pw.length > 100) return false;
    if (!/[a-zA-Z]/.test(pw)) return false;
    if (!/[0-9]/.test(pw)) return false;
    if (email && pw.toLowerCase().trim() === email.toLowerCase().trim()) return false;
    return true;
  };

  const getReqPasswordHelpText = (pw, email, verified) => {
    if (!verified) return 'Verify your email with the 6-digit code to continue';
    if (!pw) return 'Minimum 8 characters. Use letters and numbers.';
    if (pw.length < 8) return 'Password must be at least 8 characters.';
    if (!/[a-zA-Z]/.test(pw)) return 'Password must contain at least one letter.';
    if (!/[0-9]/.test(pw)) return 'Password must contain at least one number.';
    if (email && pw.toLowerCase().trim() === email.toLowerCase().trim()) return 'Password cannot match your email address.';
    return null;
  };

  // ── OTP verification states (Student Register flow) ──
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef([]);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) {
          clearInterval(timer);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const isRegister = mode === 'register';
  const isRequest = mode === 'request';
  const isSignIn = mode === 'signin' || mode === 'login';
  const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e?.trim());

  async function handleSendOtp() {
    if (!isValidEmail(form.email)) {
      setMsg({ text: 'Please enter a valid email address first.', type: 'err' });
      return;
    }
    setOtpSending(true);
    setMsg({ text: '', type: '' });
    try {
      const res = await api.auth.sendOtp(form.email.trim());
      setOtpSent(true);
      setCooldown(res.resendAfterSeconds || 60);
      setMsg({
        text: `We sent a 6-digit code to ${form.email.trim()}. It expires in 10 minutes.`,
        type: 'ok',
      });
      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 100);
    } catch (err) {
      if (err.status === 409) {
        setMsg({
          text: 'An account with this email already exists. Try signing in.',
          type: 'err',
        });
      } else if (err.status === 429) {
        const wait = err.data?.retryAfterSeconds || 60;
        setCooldown(wait);
        setMsg({
          text: err.message || `Please wait ${wait} seconds before requesting another code.`,
          type: 'err',
        });
      } else {
        setMsg({ text: err.message || 'Failed to send verification code.', type: 'err' });
      }
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyOtp(fullCode) {
    if (!fullCode || fullCode.length !== 6) return;
    setOtpVerifying(true);
    setMsg({ text: '', type: '' });
    try {
      const res = await api.auth.verifyOtp(form.email.trim(), fullCode);
      setOtpVerified(true);
      setVerificationToken(res.verificationToken);
      setMsg({ text: 'Email verified successfully! Please enter your password to complete registration.', type: 'ok' });
      setTimeout(() => {
        document.getElementById('reg-password')?.focus();
      }, 100);
    } catch (err) {
      setMsg({
        text: err.message || 'Incorrect verification code. Please check and try again.',
        type: 'err',
      });
    } finally {
      setOtpVerifying(false);
    }
  }

  function handleOtpDigitChange(index, val) {
    const char = val.replace(/\D/g, '').slice(-1);
    const newDigits = [...otpDigits];
    newDigits[index] = char;
    setOtpDigits(newDigits);

    if (char && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }

    const joined = newDigits.join('');
    if (joined.length === 6) {
      handleVerifyOtp(joined);
    }
  }

  function handleOtpDigitKeyDown(index, e) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  function handleOtpPaste(e) {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const newDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i];
    }
    setOtpDigits(newDigits);
    const nextFocus = Math.min(pasted.length, 5);
    otpRefs.current[nextFocus]?.focus();
    if (pasted.length === 6) {
      handleVerifyOtp(pasted);
    }
  }

  function handleChangeEmail() {
    setOtpVerified(false);
    setOtpSent(false);
    setVerificationToken('');
    setOtpDigits(['', '', '', '', '', '']);
    setMsg({ text: '', type: '' });
  }

  function handleEmailChange(e) {
    if (otpVerified) {
      setOtpVerified(false);
      setVerificationToken('');
      setOtpSent(false);
    }
    handleChange(e);
  }

  // Handle Google OAuth callback (?token=... or ?error=...)
  React.useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const isLogout = p.get('logout') === '1' || p.get('logout') === 'true';
    const token = p.get('token');
    const redirect = p.get('redirect') || '/dashboard';
    const error = p.get('error');

    if (isLogout) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.clear();
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    // Clean URL immediately
    if (token || error) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (token) {
      localStorage.setItem('token', token);
      const isNew = p.get('isNew') === 'true' || p.get('isNew') === true;
      // Fetch user info in background to cache in localStorage
      api.get('/auth/me')
        .then((data) => {
          if (data?.user) {
            localStorage.setItem('user', JSON.stringify(data.user));
          }
        })
        .catch(() => {})
        .finally(() => {
          const target = isNew ? '/onboarding' : redirect;
          setTimeout(() => navigate(target), 900);
        });
      return;
    }

    // If already logged in, check role against current portal
    const savedToken = localStorage.getItem('token');
    if (savedToken && !isLogout) {
      api.get('/auth/me')
        .then((data) => {
          const u = data?.user || data;
          if (u?.role) {
            const userPortal = (function(r) {
              if (r === 'admin' || r === 'superadmin') return 'admin';
              if (r === 'verifier') return 'verifier';
              if (r === 'provider') return 'provider';
              return 'student';
            })(u.role);

            // If user's role matches the selected portal, redirect to their dashboard
            if (userPortal === currentPortal) {
              navigate(ROLE_HOME[u.role] || '/dashboard', { replace: true });
            }
          }
        })
        .catch(() => {});
    }
  }, [navigate, currentPortal]);

  function switchMode(next) {
    setMode(next);
    setMsg({ text: '', type: '' });
    setReqMsg({ text: '', type: '' });
    setShowPw(false);
    setShowReqPw(false);
    setTimeout(() => {
      headingRef.current?.focus();
    }, 50);
  }

  function handleTabKeyDown(e, tabIndex) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = (tabIndex + 1) % portalTabs.length;
      switchMode(portalTabs[nextIdx].key);
      tabRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = (tabIndex - 1 + portalTabs.length) % portalTabs.length;
      switchMode(portalTabs[prevIdx].key);
      tabRefs.current[prevIdx]?.focus();
    }
  }

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function handleReqChange(e) {
    const { name, value, type, checked } = e.target;
    setReqForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }

  function handleGoogleSignIn() {
    setGoogleLoading(true);
    const cb = new URLSearchParams(window.location.search).get('callbackUrl') || '';
    window.location.href = api.auth.googleUrl(cb);
  }

  // ── Two-step Access Request OTP & Form Handlers (Provider & Verifier) ──
  async function handleSendReqOtp() {
    if (!isValidEmail(reqForm.email)) {
      setReqMsg({ text: 'Please enter a valid work email address first.', type: 'err' });
      return;
    }
    setReqOtpSending(true);
    setReqMsg({ text: '', type: '' });
    try {
      const res = await api.public.sendAccessOtp(
        reqForm.email.trim(),
        currentPortal === 'verifier' ? 'verifier' : 'provider'
      );
      setReqOtpSent(true);
      setReqCooldown(res.resendAfterSeconds || 60);
      setReqMsg({
        text: `We sent a 6-digit code to ${reqForm.email.trim()}. It expires in 10 minutes.`,
        type: 'ok',
      });
      setTimeout(() => {
        reqOtpRefs.current[0]?.focus();
      }, 100);
    } catch (err) {
      if (err.status === 429) {
        const wait = err.data?.retryAfterSeconds || 60;
        setReqCooldown(wait);
        setReqMsg({
          text: err.message || `Please wait ${wait} seconds before requesting another code.`,
          type: 'err',
        });
      } else {
        setReqMsg({ text: err.message || 'Failed to send verification code.', type: 'err' });
      }
    } finally {
      setReqOtpSending(false);
    }
  }

  async function handleVerifyReqOtp(fullCode) {
    if (!fullCode || fullCode.length !== 6) return;
    setReqOtpVerifying(true);
    setReqMsg({ text: '', type: '' });
    try {
      const res = await api.public.verifyAccessOtp(
        reqForm.email.trim(),
        fullCode,
        currentPortal === 'verifier' ? 'verifier' : 'provider'
      );
      setReqOtpVerified(true);
      setReqVerificationToken(res.verificationToken);
      setReqMsg({ text: 'Email verified successfully! Now choose a password.', type: 'ok' });
      setTimeout(() => {
        document.getElementById('req-password')?.focus();
      }, 100);
    } catch (err) {
      setReqMsg({
        text: err.message || 'Incorrect verification code. Please check and try again.',
        type: 'err',
      });
    } finally {
      setReqOtpVerifying(false);
    }
  }

  function handleReqOtpDigitChange(index, val) {
    const char = val.replace(/\D/g, '').slice(-1);
    const newDigits = [...reqOtpDigits];
    newDigits[index] = char;
    setReqOtpDigits(newDigits);

    if (char && index < 5) {
      reqOtpRefs.current[index + 1]?.focus();
    }

    const joined = newDigits.join('');
    if (joined.length === 6) {
      handleVerifyReqOtp(joined);
    }
  }

  function handleReqOtpDigitKeyDown(index, e) {
    if (e.key === 'Backspace' && !reqOtpDigits[index] && index > 0) {
      reqOtpRefs.current[index - 1]?.focus();
    }
  }

  function handleReqOtpPaste(e) {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const newDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      newDigits[i] = pasted[i];
    }
    setReqOtpDigits(newDigits);
    const nextFocus = Math.min(pasted.length, 5);
    reqOtpRefs.current[nextFocus]?.focus();
    if (pasted.length === 6) {
      handleVerifyReqOtp(pasted);
    }
  }

  function handleChangeReqEmail() {
    setReqOtpVerified(false);
    setReqOtpSent(false);
    setReqVerificationToken('');
    setReqPassword('');
    setReqOtpDigits(['', '', '', '', '', '']);
    setReqMsg({ text: '', type: '' });
  }

  function handleReqEmailChange(e) {
    if (reqOtpVerified || reqOtpSent) {
      setReqOtpVerified(false);
      setReqOtpSent(false);
      setReqVerificationToken('');
      setReqPassword('');
      setReqOtpDigits(['', '', '', '', '', '']);
    }
    handleReqChange(e);
  }

  // Handle Request Access submit (Step 2 submit)
  async function handleRequestAccessSubmit(e) {
    e.preventDefault();
    setReqMsg({ text: '', type: '' });

    if (!reqOtpVerified || !reqVerificationToken) {
      setReqMsg({ text: 'Please verify your work email with OTP first.', type: 'err' });
      setReqStep(1);
      return;
    }

    if (!isReqPasswordValid(reqPassword, reqForm.email)) {
      setReqMsg({ text: 'Please provide a valid password (minimum 8 characters with letters and numbers).', type: 'err' });
      setReqStep(1);
      return;
    }

    if (!reqForm.name.trim() || reqForm.name.trim().length < 2) {
      setReqMsg({ text: 'Please enter your full name (at least 2 characters).', type: 'err' });
      return;
    }
    if (!reqForm.organization.trim() || reqForm.organization.trim().length < 2) {
      setReqMsg({ text: 'Please enter your organization or institution name.', type: 'err' });
      return;
    }
    if (!reqForm.message.trim() || reqForm.message.trim().length < 10) {
      setReqMsg({ text: 'Please describe why you need access (minimum 10 characters).', type: 'err' });
      return;
    }
    if (!reqForm.consent) {
      setReqMsg({ text: 'You must consent to identity verification and communications.', type: 'err' });
      return;
    }

    setReqLoading(true);
    try {
      await api.public.requestAccess({
        requestedRole: currentPortal === 'verifier' ? 'verifier' : 'provider',
        role: currentPortal === 'verifier' ? 'verifier' : 'provider',
        verificationToken: reqVerificationToken,
        password: reqPassword,
        fullName: reqForm.name.trim(),
        name: reqForm.name.trim(),
        email: reqForm.email.trim(),
        organizationName: reqForm.organization.trim(),
        organization: reqForm.organization.trim(),
        position: reqForm.position.trim(),
        message: reqForm.message.trim(),
        consent: Boolean(reqForm.consent),
        website: reqForm.website,
      });
      setReqSubmitted(true);
    } catch (err) {
      setReqMsg({ text: err.message || 'Failed to submit access request. Please try again.', type: 'err' });
    } finally {
      setReqLoading(false);
    }
  }

  // Handle Sign in & Student Registration submit
  async function handleSubmit(e) {
    e.preventDefault();
    setMsg({ text: '', type: '' });

    if (isRegister) {
      if (!form.email.trim()) {
        setMsg({ text: 'Please enter your email address.', type: 'err' });
        return;
      }
      if (!otpVerified || !verificationToken) {
        setMsg({ text: 'Please verify your email with the 6-digit OTP code before creating your account.', type: 'err' });
        return;
      }
      if (form.password.length < 8) {
        setMsg({ text: 'Password must be at least 8 characters.', type: 'err' });
        return;
      }
    } else {
      if (!form.email.trim()) {
        setMsg({ text: 'Please enter your email address.', type: 'err' });
        return;
      }
      if (form.password.length < 8) {
        setMsg({ text: 'Password must be at least 8 characters.', type: 'err' });
        return;
      }
    }

    setLoading(true);

    try {
      if (isRegister) {
        const derivedName = form.email.trim().split('@')[0].replace(/[._-]/g, ' ');
        const formattedName = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);
        const data = await api.post('/auth/register', {
          fullName: formattedName,
          name: formattedName,
          email: form.email.trim(),
          password: form.password,
          verificationToken,
        });

        if (data?.token) {
          localStorage.setItem('token', data.token);
        }
        if (data?.user) {
          localStorage.setItem('user', JSON.stringify(data.user));
        }

        setMsg({ text: 'Account created! Setting up your profile…', type: 'ok' });
        setTimeout(() => navigate('/onboarding'), 900);
      } else {
        const data = await api.auth.login(form.email.trim(), form.password, currentPortal);

        localStorage.setItem('token', data.token);
        if (data.user) {
          localStorage.setItem('user', JSON.stringify(data.user));
        }

        setMsg({ text: 'Signed in successfully! Redirecting…', type: 'ok' });

        // Safe callbackUrl check: must start with "/" and not external
        const safeCallback = (function() {
          const cb = new URLSearchParams(window.location.search).get('callbackUrl');
          if (cb && cb.startsWith('/') && !cb.startsWith('//')) return cb;
          return null;
        })();

        // Route based on user role
        const role = data.user && data.user.role;
        const target = safeCallback || ROLE_HOME[role] || '/dashboard';

        setTimeout(() => {
          navigate(target);
        }, 900);
      }
    } catch (err) {
      if (err.code === 'wrong_portal') {
        const suggested = err.suggestedPortal || 'student';
        const suggestedName = {
          student: 'Student Portal',
          verifier: 'Verifier Portal',
          provider: 'Provider Portal',
          admin: 'Superadmin Portal',
        }[suggested] || `${suggested.toUpperCase()} Portal`;

        setWrongPortalInfo({
          message: `This account does not have access to the ${portalConfig.name}. Use the ${suggestedName} instead.`,
          suggestedPortal: suggested,
          suggestedName,
        });
        setMsg({ text: '', type: '' });
        return;
      }

      if (err.code === 'access_pending' || err.data?.code === 'access_pending') {
        setMsg({
          text: 'Your request is waiting for approval. We will email you.',
          type: 'err',
        });
        return;
      }

      setMsg({
        text: err.message || 'Cannot reach the server. Please verify the API configuration and ensure the backend is running.',
        type: 'err',
      });
    } finally {
      setLoading(false);
    }
  }

  // Handle Forgot Password link click
  async function handleForgotPassword(e) {
    e.preventDefault();
    setMsg({ text: '', type: '' });

    let targetEmail = form.email.trim();
    if (!targetEmail) {
      setMsg({
        text: 'Please enter your email address in the field above to receive a password reset link.',
        type: 'err',
      });
      return;
    }

    // Auto-normalize accidental domain typos such as .ocm -> .com
    targetEmail = targetEmail.replace(/@gmail\.ocm$/i, '@gmail.com').replace(/\.ocm$/i, '.com');
    if (form.email !== targetEmail) {
      setForm((prev) => ({ ...prev, email: targetEmail }));
    }

    if (!isValidEmail(targetEmail)) {
      setMsg({
        text: 'Please enter a valid email address.',
        type: 'err',
      });
      return;
    }

    setForgotLoading(true);
    try {
      const res = await api.auth.forgotPassword(targetEmail, currentPortal);
      setMsg({
        text: res?.message || `Password reset link has been sent to ${targetEmail}. Please check your inbox and spam folder.`,
        type: 'ok',
      });
    } catch (err) {
      console.error('Forgot password error:', err);
      setMsg({
        text: err.message || 'Failed to send password reset email. Please try again.',
        type: 'err',
      });
    } finally {
      setForgotLoading(false);
    }
  }

  // Handle Reset Password submit from email link
  async function handleResetPasswordSubmit(e) {
    e.preventDefault();
    setMsg({ text: '', type: '' });

    if (resetForm.password.length < 8) {
      setMsg({ text: 'Password must be at least 8 characters long.', type: 'err' });
      return;
    }
    if (resetForm.password !== resetForm.confirmPassword) {
      setMsg({ text: 'Passwords do not match.', type: 'err' });
      return;
    }

    setResetLoading(true);
    try {
      const res = await api.auth.resetPassword(resetToken, resetForm.password);
      setMsg({
        text: res?.message || 'Password reset successfully! Please sign in with your new password.',
        type: 'ok',
      });
      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('resetToken');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
        setMode('signin');
      }, 1800);
    } catch (err) {
      console.error('Reset password error:', err);
      setMsg({
        text: err.message || 'Failed to reset password. The link may have expired or is invalid.',
        type: 'err',
      });
    } finally {
      setResetLoading(false);
    }
  }

  // Dynamic headings and subtitles per portal and active tab
  const headings = (function() {
    if (resetToken) {
      return {
        title: 'Set new password',
        subtitle: 'Enter a new secure password for your account.',
      };
    }
    if (currentPortal === 'student') {
      return isRegister
        ? { title: 'Create your account', subtitle: 'Start finding scholarships that match your profile.' }
        : { title: 'Welcome back', subtitle: 'Sign in to continue to the Student Portal.' };
    }
    if (currentPortal === 'provider') {
      return isRequest
        ? { title: 'Request provider access', subtitle: 'Tell us about your organization. Our team reviews every request.' }
        : { title: 'Sign in to Provider Portal', subtitle: 'Access your provider dashboard and scholarship programs.' };
    }
    if (currentPortal === 'verifier') {
      return isRequest
        ? { title: 'Request verifier access', subtitle: 'Tell us about your institution. Our team reviews every request.' }
        : { title: 'Sign in to Verifier Portal', subtitle: 'Access your verifier dashboard to review student applications.' };
    }
    return {
      title: 'Sign in to Superadmin Portal',
      subtitle: 'Access system governance and platform administration.',
    };
  })();

  return (
    <div className="auth-page">
      <div
        className="auth-card"
        style={{
          '--portal-accent': portalConfig.accent,
          '--portal-gradient': portalConfig.gradient,
        }}
      >
        {/* ── Left decorative panel ── */}
        <div className={`auth-panel auth-panel-${currentPortal}`}>
          {/* Background photo */}
          <img
            src={`/portals/${currentPortal}.jpg`}
            alt=""
            className="panel-bg-photo"
            loading="eager"
          />

          {/* Readability gradient overlay in portal brand color */}
          <div className={`panel-overlay panel-overlay-${currentPortal}`} />

          {/* Project logo block at top left */}
          <div className="panel-logo">
            <div className="panel-icon-wrap shadow-pop">
              <LogoIcon />
            </div>
            <div className="panel-name">
              Scholarship Navigator
              <span style={{ color: '#F2B53D' }}>{portalConfig.name}</span>
            </div>
          </div>

          {/* Tagline & stats at the bottom over the darker gradient */}
          <div className="panel-bottom-content">
            <p className="panel-quote">
              {portalConfig.tagline}
            </p>

            <div className="panel-stats">
              {portalConfig.stats.map((s, idx) => (
                <div className="stat" key={idx}>
                  <div className="stat-n">{s.n}</div>
                  <div className="stat-l">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right form panel ── */}
        <div className="auth-form-panel">
          {/* Portal badge */}
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '1.25rem' }}>
            <span style={{
              backgroundColor: portalConfig.bg,
              color: portalConfig.text,
              border: `1.5px solid ${portalConfig.accent}`,
              padding: '0.35rem 0.85rem',
              borderRadius: '9999px',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              letterSpacing: '-0.01em',
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: portalConfig.accent }} />
              {portalConfig.name}
            </span>
          </div>

          {/* Wrong Portal Error Alert with Switch Button */}
          {wrongPortalInfo && (
            <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', padding: '0.85rem 1rem', borderRadius: 10, fontSize: '0.86rem', color: '#991b1b', marginBottom: '1.25rem', lineHeight: 1.45 }}>
              <p style={{ margin: '0 0 0.6rem', fontWeight: 500 }}>
                {wrongPortalInfo.message}
              </p>
              <Link
                to={`/auth?portal=${wrongPortalInfo.suggestedPortal}`}
                className="btn btn-p"
                style={{ display: 'inline-block', padding: '0.45rem 0.95rem', fontSize: '0.84rem', textDecoration: 'none', borderRadius: 6, color: '#ffffff' }}
                onClick={() => setWrongPortalInfo(null)}
              >
                Switch to {wrongPortalInfo.suggestedName} →
              </Link>
            </div>
          )}

          <div className="form-header">
            <h1 ref={headingRef} tabIndex={-1} style={{ outline: 'none' }}>
              {headings.title}
            </h1>
            <p>
              {headings.subtitle}
            </p>
            {isRequest && !reqSubmitted && (
              <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600, marginTop: '0.35rem' }}>
                Step {reqStep} of 2
              </div>
            )}
          </div>

          {/* Accessible Tab Switcher (Student, Provider, Verifier) */}
          {portalTabs.length > 1 && !resetToken && (
            <div className="tabs" role="tablist" aria-label={`${portalConfig.name} authentication tabs`}>
              {portalTabs.map((tab, idx) => {
                const isActive = (tab.key === 'signin' && isSignIn) ||
                                 (tab.key === 'register' && isRegister) ||
                                 (tab.key === 'request' && isRequest);
                return (
                  <button
                    key={tab.key}
                    ref={(el) => (tabRefs.current[idx] = el)}
                    className={`tab ${isActive ? 'active' : ''}`}
                    role="tab"
                    id={`tab-${tab.key}`}
                    aria-selected={isActive}
                    aria-controls={`panel-${tab.key}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => switchMode(tab.key)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* ══════════════ RESET PASSWORD VIEW (when resetToken present in URL) ══════════════ */}
          {resetToken ? (
            <div id="panel-reset-password">
              <form onSubmit={handleResetPasswordSubmit} noValidate>
                {/* New Password */}
                <div className="field">
                  <label htmlFor="resetPassword">New Password</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      id="resetPassword"
                      name="password"
                      placeholder="Minimum 8 characters"
                      minLength={8}
                      autoComplete="new-password"
                      value={resetForm.password}
                      onChange={(e) => setResetForm((prev) => ({ ...prev, password: e.target.value }))}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowResetPw((p) => !p)}
                      aria-label={showResetPw ? 'Hide password' : 'Show password'}
                    >
                      {showResetPw ? <EyeOff /> : <EyeOn />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="field">
                  <label htmlFor="resetConfirmPassword">Confirm New Password</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <input
                      type={showResetConfirmPw ? 'text' : 'password'}
                      id="resetConfirmPassword"
                      name="confirmPassword"
                      placeholder="Re-enter password"
                      minLength={8}
                      autoComplete="new-password"
                      value={resetForm.confirmPassword}
                      onChange={(e) => setResetForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowResetConfirmPw((p) => !p)}
                      aria-label={showResetConfirmPw ? 'Hide password' : 'Show password'}
                    >
                      {showResetConfirmPw ? <EyeOff /> : <EyeOn />}
                    </button>
                  </div>
                </div>

                {/* Message */}
                {msg.text && (
                  <div className={`msg msg-${msg.type}`} role="alert" aria-live="polite">
                    {msg.text}
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  className={`submit-btn${resetLoading ? ' loading' : ''}`}
                  disabled={resetLoading}
                >
                  {resetLoading ? <span className="spin" /> : 'Set new password'}
                </button>
              </form>

              <div style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.88rem' }}>
                <button
                  type="button"
                  className="switch-link"
                  onClick={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('resetToken');
                    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                    window.location.reload();
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    font: 'inherit',
                    color: portalConfig.accent || 'var(--color-primary, #1f4fd8)',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  ← Back to sign in
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* ══════════════ TAB 1: REQUEST ACCESS (Provider & Verifier) ══════════════ */}
          {isRequest && (
            <div id="panel-request" role="tabpanel" aria-labelledby="tab-request">
              {reqSubmitted ? (
                <div style={{
                  background: '#f0fdf4',
                  border: '1.5px solid #86efac',
                  borderRadius: 14,
                  padding: '1.75rem 1.25rem',
                  textAlign: 'center',
                  margin: '1.25rem 0',
                }}>
                  <div style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1rem',
                  }}>
                    <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  </div>
                  <h3 style={{ margin: '0 0 0.5rem', color: '#166534', fontSize: '1.2rem', fontWeight: 700 }}>
                    Request Received
                  </h3>
                  <p style={{ margin: '0 0 1.5rem', color: '#15803d', fontSize: '0.94rem', lineHeight: 1.55 }}>
                    Thanks. Our team will review your request and email you within 2 working days.
                  </p>
                  <button
                    type="button"
                    className="submit-btn"
                    onClick={() => switchMode('signin')}
                    style={{ margin: '0 auto', maxWidth: '240px' }}
                  >
                    Sign in to Portal
                  </button>
                </div>
              ) : reqStep === 1 ? (
                /* ─── STEP 1: VERIFY YOUR EMAIL ─── */
                <form className="auth-form" onSubmit={(e) => { e.preventDefault(); if (reqOtpVerified && isReqPasswordValid(reqPassword, reqForm.email)) { setReqStep(2); setReqMsg({ text: '', type: '' }); } }} noValidate>
                  {/* Honeypot field (hidden from real visitors) */}
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={reqForm.website}
                    onChange={handleReqChange}
                    style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', left: '-9999px' }}
                    aria-hidden="true"
                  />

                  {/* Work email with inline Send OTP */}
                  <div className="field">
                    <label htmlFor="req-email">Work email</label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="m2 7 10 7 10-7" />
                      </svg>
                      <input
                        type="email"
                        id="req-email"
                        name="email"
                        placeholder="name@organization.org"
                        value={reqForm.email}
                        onChange={handleReqEmailChange}
                        readOnly={reqOtpVerified}
                        style={{ paddingRight: reqOtpVerified ? '142px' : '108px' }}
                        required
                      />

                      {/* Send OTP button */}
                      {!reqOtpVerified && (
                        <button
                          type="button"
                          className="otp-inline-action"
                          onClick={handleSendReqOtp}
                          disabled={!isValidEmail(reqForm.email) || reqOtpSending || reqCooldown > 0}
                          aria-label="Send verification code"
                        >
                          <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <rect x="2" y="4" width="20" height="16" rx="2" />
                            <path d="m2 7 10 7 10-7" />
                          </svg>
                          {reqOtpSending
                            ? 'Sending…'
                            : reqCooldown > 0
                            ? `Resend in 0:${reqCooldown < 10 ? '0' : ''}${reqCooldown}`
                            : reqOtpSent
                            ? 'Resend OTP'
                            : 'Send OTP'}
                        </button>
                      )}

                      {/* Email verified badge */}
                      {reqOtpVerified && (
                        <div className="otp-verified-badge" role="status">
                          <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                          <span>Verified</span>
                          <button
                            type="button"
                            className="otp-change-btn"
                            onClick={handleChangeReqEmail}
                            title="Change email address"
                          >
                            Change
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 6-box OTP entry container */}
                    {reqOtpSent && !reqOtpVerified && (
                      <div className="otp-container" aria-live="polite">
                        <p className="otp-info-text">
                          Code expires in 10 minutes. Resend in 0:{reqCooldown < 10 ? '0' : ''}${reqCooldown}
                        </p>
                        <div className="otp-boxes-row" onPaste={handleReqOtpPaste}>
                          {reqOtpDigits.map((digit, idx) => (
                            <input
                              key={idx}
                              ref={(el) => (reqOtpRefs.current[idx] = el)}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={1}
                              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                              className={`otp-box-input ${digit ? 'filled' : ''}`}
                              value={digit}
                              onChange={(e) => handleReqOtpDigitChange(idx, e.target.value)}
                              onKeyDown={(e) => handleReqOtpDigitKeyDown(idx, e)}
                              aria-label={`Digit ${idx + 1} of verification code`}
                            />
                          ))}
                        </div>

                        <div className="otp-actions-row">
                          <button
                            type="button"
                            className="otp-verify-btn"
                            onClick={() => handleVerifyReqOtp(reqOtpDigits.join(''))}
                            disabled={reqOtpDigits.join('').length !== 6 || reqOtpVerifying}
                          >
                            {reqOtpVerifying ? 'Verifying…' : 'Verify'}
                          </button>

                          <button
                            type="button"
                            className="otp-resend-link"
                            onClick={handleSendReqOtp}
                            disabled={reqCooldown > 0 || reqOtpSending}
                          >
                            {reqCooldown > 0
                              ? `Resend in 0:${reqCooldown < 10 ? '0' : ''}${reqCooldown}`
                              : 'Resend code'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Password field shown after email is verified */}
                  {reqOtpVerified && (
                    <div className="field">
                      <label htmlFor="req-password">Password</label>
                      <div className="input-wrap">
                        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <rect x="3" y="11" width="18" height="11" rx="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        <input
                          type={showReqPw ? 'text' : 'password'}
                          id="req-password"
                          name="req-password"
                          placeholder="Minimum 8 characters"
                          minLength={8}
                          maxLength={100}
                          autoComplete="new-password"
                          value={reqPassword}
                          onChange={(e) => setReqPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="pw-toggle"
                          onClick={() => setShowReqPw((p) => !p)}
                          aria-label={showReqPw ? 'Hide password' : 'Show password'}
                        >
                          {showReqPw ? <EyeOff /> : <EyeOn />}
                        </button>
                      </div>
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                        Minimum 8 characters. Use letters and numbers.
                      </p>
                    </div>
                  )}

                  {/* Message */}
                  {reqMsg.text && (
                    <div className={`msg msg-${reqMsg.type}`} role="alert" aria-live="polite">
                      {reqMsg.text}
                    </div>
                  )}

                  {/* Next helper text if disabled */}
                  {!isReqPasswordValid(reqPassword, reqForm.email) && (
                    <p style={{ margin: '0.25rem 0 0.5rem', fontSize: '0.8rem', color: '#64748b', textAlign: 'center' }}>
                      {getReqPasswordHelpText(reqPassword, reqForm.email, reqOtpVerified)}
                    </p>
                  )}

                  {/* Next Button */}
                  <button
                    type="button"
                    className="submit-btn"
                    onClick={() => {
                      if (reqOtpVerified && isReqPasswordValid(reqPassword, reqForm.email)) {
                        setReqStep(2);
                        setReqMsg({ text: '', type: '' });
                      }
                    }}
                    disabled={!reqOtpVerified || !isReqPasswordValid(reqPassword, reqForm.email)}
                  >
                    Next
                  </button>
                </form>
              ) : (
                /* ─── STEP 2: YOUR DETAILS ─── */
                <form className="auth-form" onSubmit={handleRequestAccessSubmit} noValidate>
                  {/* Honeypot field (hidden from real visitors) */}
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={reqForm.website}
                    onChange={handleReqChange}
                    style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', left: '-9999px' }}
                    aria-hidden="true"
                  />

                  {/* Back link */}
                  <div style={{ marginBottom: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setReqStep(1);
                        setReqMsg({ text: '', type: '' });
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#64748b',
                        fontSize: '0.84rem',
                        cursor: 'pointer',
                        padding: 0,
                        textDecoration: 'underline',
                        fontWeight: 500,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      ← Back
                    </button>
                  </div>

                  {/* Full name */}
                  <div className="field">
                    <label htmlFor="req-name">Full name</label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                      </svg>
                      <input
                        type="text"
                        id="req-name"
                        name="name"
                        placeholder="e.g. Dr. Rajesh Sharma"
                        value={reqForm.name}
                        onChange={handleReqChange}
                        required
                      />
                    </div>
                  </div>

                  {/* Work email (read-only with lock icon) */}
                  <div className="field">
                    <label htmlFor="req-email-step2">Work email</label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="3" y="11" width="18" height="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      <input
                        type="email"
                        id="req-email-step2"
                        name="email"
                        value={reqForm.email}
                        readOnly
                        style={{ backgroundColor: '#f8fafc', color: '#475569', cursor: 'not-allowed' }}
                      />
                    </div>
                  </div>

                  {/* Organization name */}
                  <div className="field">
                    <label htmlFor="req-org">
                      {currentPortal === 'verifier' ? 'College / University / Institution' : 'Organization / Foundation'}
                    </label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1m4 0h1m-6 4h1m4 0h1" />
                      </svg>
                      <input
                        type="text"
                        id="req-org"
                        name="organization"
                        placeholder={currentPortal === 'verifier' ? 'e.g. National Institute of Technology' : 'e.g. Apex Global Education Trust'}
                        value={reqForm.organization}
                        onChange={handleReqChange}
                        required
                      />
                    </div>
                  </div>

                  {/* Role or position */}
                  <div className="field">
                    <label htmlFor="req-pos">Role or position <span style={{ color: '#94a3b8', fontWeight: 400 }}>(optional)</span></label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="2" y="7" width="20" height="14" rx="2" />
                        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                      </svg>
                      <input
                        type="text"
                        id="req-pos"
                        name="position"
                        placeholder="e.g. Dean of Academic Affairs / Program Manager"
                        value={reqForm.position}
                        onChange={handleReqChange}
                      />
                    </div>
                  </div>

                  {/* Message */}
                  <div className="field">
                    <label htmlFor="req-msg">Why you need access</label>
                    <div className="input-wrap">
                      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ top: '1rem', position: 'absolute' }}>
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                      <textarea
                        id="req-msg"
                        name="message"
                        rows={3}
                        placeholder={
                          currentPortal === 'verifier'
                            ? 'Explain your institution verification role and student enrollment volume...'
                            : 'Explain what scholarship schemes or grants your organization disburses...'
                        }
                        value={reqForm.message}
                        onChange={handleReqChange}
                        required
                      />
                    </div>
                  </div>

                  {/* Consent checkbox */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', margin: '0.4rem 0 1rem' }}>
                    <input
                      type="checkbox"
                      id="req-consent"
                      name="consent"
                      checked={reqForm.consent}
                      onChange={handleReqChange}
                      style={{ marginTop: '0.2rem', accentColor: portalConfig.accent, width: 16, height: 16, cursor: 'pointer' }}
                      required
                    />
                    <label htmlFor="req-consent" style={{ fontSize: '0.86rem', color: '#4a5a74', cursor: 'pointer', lineHeight: 1.45 }}>
                      I agree that you may contact me about this request and verify organizational credentials.
                    </label>
                  </div>

                  {/* Error Message */}
                  {reqMsg.text && (
                    <div className={`msg msg-${reqMsg.type}`} role="alert" aria-live="polite">
                      {reqMsg.text}
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    type="submit"
                    className={`submit-btn${reqLoading ? ' loading' : ''}`}
                    disabled={reqLoading}
                  >
                    {reqLoading ? <span className="spin" /> : 'Request access'}
                  </button>
                </form>
              )}

              {/* Switch link under request form */}
              <p className="foot-text" style={{ marginTop: '1.25rem' }}>
                Already approved?{' '}
                <button
                  type="button"
                  className="switch-link"
                  onClick={() => switchMode('signin')}
                  style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}
                >
                  Sign in
                </button>
              </p>
            </div>
          )}

          {/* ══════════════ TAB 1 (Student): REGISTER FORM ══════════════ */}
          {isRegister && (
            <div id="panel-register" role="tabpanel" aria-labelledby="tab-register">
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {/* Email address with OTP verification */}
                <div className="field">
                  <label htmlFor="email">Email address</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m2 7 10 7 10-7" />
                    </svg>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      placeholder={portalConfig.emailPlaceholder}
                      autoComplete="email"
                      value={form.email}
                      onChange={handleEmailChange}
                      readOnly={otpVerified}
                      style={{ paddingRight: otpVerified ? '142px' : '108px' }}
                      required
                    />

                    {/* Send OTP button */}
                    {!otpVerified && (
                      <button
                        type="button"
                        className="otp-inline-action"
                        onClick={handleSendOtp}
                        disabled={!isValidEmail(form.email) || otpSending || cooldown > 0}
                        aria-label="Send verification code"
                      >
                        <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <path d="m2 7 10 7 10-7" />
                        </svg>
                        {otpSending
                          ? 'Sending…'
                          : cooldown > 0
                          ? `Resend in 0:${cooldown < 10 ? '0' : ''}${cooldown}`
                          : otpSent
                          ? 'Resend OTP'
                          : 'Send OTP'}
                      </button>
                    )}

                    {/* Email verified badge */}
                    {otpVerified && (
                      <div className="otp-verified-badge" role="status">
                        <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                        <span>Verified</span>
                        <button
                          type="button"
                          className="otp-change-btn"
                          onClick={handleChangeEmail}
                          title="Change email address"
                        >
                          Change
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 6-box OTP entry container */}
                  {otpSent && !otpVerified && (
                    <div className="otp-container" aria-live="polite">
                      <p className="otp-info-text">
                        We sent a 6-digit code to <strong>{form.email}</strong>. It expires in 10 minutes.
                      </p>
                      <div className="otp-boxes-row" onPaste={handleOtpPaste}>
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={(el) => (otpRefs.current[idx] = el)}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={1}
                            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                            className={`otp-box-input ${digit ? 'filled' : ''}`}
                            value={digit}
                            onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                            onKeyDown={(e) => handleOtpDigitKeyDown(idx, e)}
                            aria-label={`Digit ${idx + 1} of verification code`}
                          />
                        ))}
                      </div>

                      <div className="otp-actions-row">
                        <button
                          type="button"
                          className="otp-verify-btn"
                          onClick={() => handleVerifyOtp(otpDigits.join(''))}
                          disabled={otpDigits.join('').length !== 6 || otpVerifying}
                        >
                          {otpVerifying ? 'Verifying…' : 'Verify'}
                        </button>

                        <button
                          type="button"
                          className="otp-resend-link"
                          onClick={handleSendOtp}
                          disabled={cooldown > 0 || otpSending}
                        >
                          {cooldown > 0
                            ? `Resend in 0:${cooldown < 10 ? '0' : ''}${cooldown}`
                            : 'Resend code'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Password after the email verification */}
                <div className="field">
                  <label htmlFor="reg-password">Password</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <input
                      type={showPw ? 'text' : 'password'}
                      id="reg-password"
                      name="password"
                      placeholder="Minimum 8 characters"
                      minLength={8}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={handleChange}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowPw((p) => !p)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff /> : <EyeOn />}
                    </button>
                  </div>
                </div>

                {/* Message */}
                {msg.text && (
                  <div className={`msg msg-${msg.type}`} role="alert" aria-live="polite">
                    {msg.text}
                  </div>
                )}

                {/* Submit */}
                <button
                  type="submit"
                  className={`submit-btn${loading ? ' loading' : ''}`}
                  disabled={loading || !otpVerified}
                  title={!otpVerified ? 'Please verify your email address to continue' : ''}
                >
                  {loading ? <span className="spin" /> : 'Create account'}
                </button>
              </form>

              {/* Google sign-in (Student Portal only) */}
              {env.enableGoogleSignin && (
                <>
                  <div className="divider">or continue with</div>
                  <div className="oauth-row" style={{ justifyContent: 'center' }}>
                    <button
                      className="oauth-btn"
                      onClick={handleGoogleSignIn}
                      disabled={googleLoading}
                      style={{ maxWidth: '260px', flex: '0 0 auto', opacity: googleLoading ? 0.75 : 1 }}
                    >
                      {googleLoading ? (
                        <span className="spin" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 48 48">
                          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.2l6.8-6.8C35.7 2.3 30.2 0 24 0 14.7 0 6.8 5.4 2.9 13.3l7.9 6.1C12.6 13.2 17.9 9.5 24 9.5z" />
                          <path fill="#4285F4" d="M46.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 6.9-10.1 6.9-17z" />
                          <path fill="#FBBC05" d="M10.8 28.6A14.4 14.4 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6L2.4 13.3A23.9 23.9 0 0 0 0 24c0 3.8.9 7.4 2.5 10.6l8.3-6z" />
                          <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.6 2.3-7.7 2.3-6.1 0-11.4-3.7-13.2-9.1l-7.9 6.1C6.8 42.6 14.7 48 24 48z" />
                        </svg>
                      )}
                      {googleLoading ? 'Connecting…' : 'Continue with Google'}
                    </button>
                  </div>
                </>
              )}

              <p className="foot-text">
                Already have an account?{' '}
                <button
                  type="button"
                  className="switch-link"
                  onClick={() => switchMode('signin')}
                  style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}
                >
                  Sign in
                </button>
              </p>
            </div>
          )}

          {/* ══════════════ TAB 2: SIGN IN FORM (All Portals) ══════════════ */}
          {isSignIn && (
            <div id="panel-signin" role="tabpanel" aria-labelledby="tab-signin">
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {/* Email address */}
                <div className="field">
                  <label htmlFor="email">Email address</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m2 7 10 7 10-7" />
                    </svg>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      placeholder={portalConfig.emailPlaceholder}
                      autoComplete="email"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="field">
                  <label htmlFor="password">Password</label>
                  <div className="input-wrap">
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <input
                      type={showPw ? 'text' : 'password'}
                      id="password"
                      name="password"
                      placeholder="Minimum 8 characters"
                      minLength={8}
                      autoComplete="current-password"
                      value={form.password}
                      onChange={handleChange}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowPw((p) => !p)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff /> : <EyeOn />}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="forgot"
                    onClick={handleForgotPassword}
                    disabled={forgotLoading}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: forgotLoading ? 'wait' : 'pointer',
                      color: 'var(--color-primary, #1f4fd8)',
                      font: 'inherit',
                      fontSize: '0.82rem',
                    }}
                  >
                    {forgotLoading ? 'Sending link…' : 'Forgot password?'}
                  </button>
                </div>

                {/* Message */}
                {msg.text && (
                  <div className={`msg msg-${msg.type}`} role="alert" aria-live="polite">
                    {msg.text}
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  className={`submit-btn${loading ? ' loading' : ''}`}
                  disabled={loading}
                >
                  {loading ? <span className="spin" /> : 'Sign in'}
                </button>
              </form>

              {/* Google OAuth (Only for Student Portal) */}
              {currentPortal === 'student' && env.enableGoogleSignin && (
                <>
                  <div className="divider">or continue with</div>
                  <div className="oauth-row" style={{ justifyContent: 'center' }}>
                    <button
                      className="oauth-btn"
                      onClick={handleGoogleSignIn}
                      disabled={googleLoading}
                      style={{ maxWidth: '260px', flex: '0 0 auto', opacity: googleLoading ? 0.75 : 1 }}
                    >
                      {googleLoading ? (
                        <span className="spin" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 48 48">
                          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.2l6.8-6.8C35.7 2.3 30.2 0 24 0 14.7 0 6.8 5.4 2.9 13.3l7.9 6.1C12.6 13.2 17.9 9.5 24 9.5z" />
                          <path fill="#4285F4" d="M46.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 6.9-10.1 6.9-17z" />
                          <path fill="#FBBC05" d="M10.8 28.6A14.4 14.4 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6L2.4 13.3A23.9 23.9 0 0 0 0 24c0 3.8.9 7.4 2.5 10.6l8.3-6z" />
                          <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.6 2.3-7.7 2.3-6.1 0-11.4-3.7-13.2-9.1l-7.9 6.1C6.8 42.6 14.7 48 24 48z" />
                        </svg>
                      )}
                      {googleLoading ? 'Connecting…' : 'Continue with Google'}
                    </button>
                  </div>
                </>
              )}

              {/* Switch link under sign in form */}
              <div style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.88rem', color: '#4a5a74' }}>
                {currentPortal === 'student' ? (
                  <p className="foot-text">
                    Don't have an account?{' '}
                    <button
                      type="button"
                      className="switch-link"
                      onClick={() => switchMode('register')}
                      style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}
                    >
                      Register
                    </button>
                  </p>
                ) : ['provider', 'verifier'].includes(currentPortal) ? (
                  <p style={{ margin: '0' }}>
                    Need access?{' '}
                    <button
                      type="button"
                      className="switch-link"
                      onClick={() => switchMode('request')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: portalConfig.accent,
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        padding: 0,
                        font: 'inherit',
                      }}
                    >
                      Request access
                    </button>
                  </p>
                ) : (
                  <p style={{ margin: '0', color: '#64748b', fontStyle: 'italic', fontSize: '0.84rem' }}>
                    Superadmin Portal: Invitation only. Accounts are created by an existing administrator.
                  </p>
                )}
              </div>
            </div>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
