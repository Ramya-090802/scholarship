import React from 'react';

/**
 * PortalHeroIllustration
 * Custom, high-fidelity scholarship and portal illustrations for the Auth showcase panel.
 */
export default function PortalHeroIllustration({ portal = 'student' }) {
  if (portal === 'verifier') {
    return (
      <div className="portal-hero-svg-wrap" aria-hidden="true">
        <svg viewBox="0 0 340 195" fill="none" xmlns="http://www.w3.org/2000/svg" className="portal-hero-svg">
          {/* Card background with glass blur look */}
          <rect x="10" y="10" width="320" height="175" rx="18" fill="rgba(255, 255, 255, 0.14)" stroke="rgba(255, 255, 255, 0.3)" strokeWidth="1.5" />
          
          {/* Top header bar */}
          <circle cx="34" cy="34" r="14" fill="#059669" />
          <path d="M28 34l4 4 8-8" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="56" y="32" fill="#ffffff" fontSize="12" fontWeight="700" fontFamily="sans-serif">Institutional Verification Cell</text>
          <text x="56" y="44" fill="rgba(255, 255, 255, 0.75)" fontSize="9.5" fontFamily="sans-serif">Central Review & Compliance Node</text>

          {/* Document card 1 */}
          <rect x="26" y="60" width="288" height="42" rx="10" fill="rgba(0, 0, 0, 0.2)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="1" />
          <rect x="36" y="69" width="24" height="24" rx="6" fill="#10B981" fillOpacity="0.25" />
          <path d="M43 75h10M43 81h7M43 87h5" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
          <text x="68" y="77" fill="#ffffff" fontSize="11" fontWeight="600" fontFamily="sans-serif">Income & Caste Certificate 2024</text>
          <text x="68" y="91" fill="#A7F3D0" fontSize="9" fontFamily="sans-serif">OCR Match: 99.4% confidence score</text>
          <rect x="238" y="70" width="66" height="22" rx="6" fill="#10B981" />
          <text x="271" y="84" fill="#ffffff" fontSize="9.5" fontWeight="700" textAnchor="middle" fontFamily="sans-serif">VERIFIED</text>

          {/* Lower checklist items */}
          <rect x="26" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="40" cy="127" r="6" fill="#10B981" />
          <path d="M37.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="52" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">SHA-256 Audit</text>
          <text x="52" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">Tamper-Proof Seal</text>

          <rect x="176" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="190" cy="127" r="6" fill="#10B981" />
          <path d="M187.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="202" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Digital Signatures</text>
          <text x="202" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">Tehsildar Verified</text>

          {/* Security badge seal on right */}
          <circle cx="285" cy="34" r="12" fill="#FBBF24" fillOpacity="0.25" stroke="#FBBF24" strokeWidth="1.5" />
          <path d="M285 28v7M285 39h.01" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (portal === 'provider') {
    return (
      <div className="portal-hero-svg-wrap" aria-hidden="true">
        <svg viewBox="0 0 340 195" fill="none" xmlns="http://www.w3.org/2000/svg" className="portal-hero-svg">
          {/* Card background */}
          <rect x="10" y="10" width="320" height="175" rx="18" fill="rgba(255, 255, 255, 0.14)" stroke="rgba(255, 255, 255, 0.3)" strokeWidth="1.5" />

          {/* Top header bar */}
          <circle cx="34" cy="34" r="14" fill="#C2410C" />
          <path d="M26 40h16M28 40V33M34 40V33M40 40V33M26 33l8-6 8 6" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="56" y="32" fill="#ffffff" fontSize="12" fontWeight="700" fontFamily="sans-serif">Scholarship Grants & DBT</text>
          <text x="56" y="44" fill="rgba(255, 255, 255, 0.75)" fontSize="9.5" fontFamily="sans-serif">End-to-End Foundation Management</text>

          {/* Highlight stat block */}
          <rect x="26" y="60" width="288" height="42" rx="10" fill="rgba(0, 0, 0, 0.22)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="1" />
          <text x="40" y="78" fill="#FDBA74" fontSize="10" fontWeight="600" fontFamily="sans-serif">TOTAL DISBURSEMENTS ACTIVE</text>
          <text x="40" y="93" fill="#ffffff" fontSize="13" fontWeight="800" fontFamily="sans-serif">₹ 50,00,000</text>
          <rect x="218" y="70" width="86" height="22" rx="6" fill="#EA580C" />
          <text x="261" y="84" fill="#ffffff" fontSize="9" fontWeight="700" textAnchor="middle" fontFamily="sans-serif">480 SCHOLARS</text>

          {/* Lower pillars */}
          <rect x="26" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="40" cy="127" r="6" fill="#F97316" />
          <text x="38" y="130" fill="#fff" fontSize="8" fontWeight="800">₹</text>
          <text x="52" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Direct Benefit (DBT)</text>
          <text x="52" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">Aadhaar Linked</text>

          <rect x="176" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="190" cy="127" r="6" fill="#10B981" />
          <path d="M187.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="202" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Verified Pool</text>
          <text x="202" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">100% Eligible</text>
        </svg>
      </div>
    );
  }

  if (portal === 'admin') {
    return (
      <div className="portal-hero-svg-wrap" aria-hidden="true">
        <svg viewBox="0 0 340 195" fill="none" xmlns="http://www.w3.org/2000/svg" className="portal-hero-svg">
          {/* Card background */}
          <rect x="10" y="10" width="320" height="175" rx="18" fill="rgba(255, 255, 255, 0.14)" stroke="rgba(255, 255, 255, 0.3)" strokeWidth="1.5" />

          {/* Top header bar */}
          <circle cx="34" cy="34" r="14" fill="#4338CA" />
          <path d="M34 26l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8v-5l7-3z" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <text x="56" y="32" fill="#ffffff" fontSize="12" fontWeight="700" fontFamily="sans-serif">Superadmin Governance</text>
          <text x="56" y="44" fill="rgba(255, 255, 255, 0.75)" fontSize="9.5" fontFamily="sans-serif">Central System Audit & Access Control</text>

          {/* Central status card */}
          <rect x="26" y="60" width="288" height="42" rx="10" fill="rgba(0, 0, 0, 0.22)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="1" />
          <circle cx="42" cy="81" r="5" fill="#10B981" />
          <text x="54" y="78" fill="#ffffff" fontSize="11" fontWeight="600" fontFamily="sans-serif">All 4 Portals Operational</text>
          <text x="54" y="91" fill="#C7D2FE" fontSize="9" fontFamily="sans-serif">Zero-Trust RBAC · 256-bit Immutable Audit Chain</text>
          <rect x="246" y="70" width="58" height="22" rx="6" fill="#4338CA" />
          <text x="275" y="84" fill="#ffffff" fontSize="9" fontWeight="700" textAnchor="middle" fontFamily="sans-serif">SECURE</text>

          {/* Lower nodes */}
          <rect x="26" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="40" cy="127" r="6" fill="#6366F1" />
          <text x="52" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Multi-Portal Sync</text>
          <text x="52" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">Active Cluster</text>

          <rect x="176" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
          <circle cx="190" cy="127" r="6" fill="#10B981" />
          <path d="M187.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="202" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Audit Log Seal</text>
          <text x="202" y="136" fill="rgba(255,255,255,0.65)" fontSize="8" fontFamily="sans-serif">Chained Block #108</text>
        </svg>
      </div>
    );
  }

  // Default: Student Portal - High-Impact Scholarship Hero Illustration
  return (
    <div className="portal-hero-svg-wrap" aria-hidden="true">
      <svg viewBox="0 0 340 195" fill="none" xmlns="http://www.w3.org/2000/svg" className="portal-hero-svg">
        {/* Decorative backdrop glow */}
        <ellipse cx="170" cy="95" rx="140" ry="75" fill="rgba(56, 189, 248, 0.15)" filter="blur(20px)" />

        {/* Card background */}
        <rect x="10" y="10" width="320" height="175" rx="18" fill="rgba(255, 255, 255, 0.14)" stroke="rgba(255, 255, 255, 0.28)" strokeWidth="1.5" />

        {/* Top Header with Graduation Cap */}
        <circle cx="34" cy="34" r="14" fill="#F2B53D" />
        <path d="M26 33l8-4 8 4-8 4-8-4zm0 2v3c0 2 3.5 3.5 8 3.5s8-1.5 8-3.5v-3" fill="#1e3a8a" />
        <path d="M42 34v5" stroke="#1e3a8a" strokeWidth="1.5" strokeLinecap="round" />
        <text x="56" y="32" fill="#ffffff" fontSize="12" fontWeight="700" fontFamily="sans-serif">National STEM Merit Scholarship</text>
        <text x="56" y="44" fill="rgba(255, 255, 255, 0.78)" fontSize="9.5" fontFamily="sans-serif">Govt of India & Trust Co-Sponsored</text>

        {/* Grant Award Banner */}
        <rect x="26" y="60" width="288" height="42" rx="10" fill="rgba(0, 0, 0, 0.22)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="1" />
        <text x="40" y="77" fill="#93C5FD" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">SCHOLARSHIP GRANT VALUE</text>
        <text x="40" y="93" fill="#FDE047" fontSize="13.5" fontWeight="800" fontFamily="sans-serif">₹ 50,000 / year</text>

        {/* AI Match Score Badge */}
        <rect x="222" y="68" width="82" height="26" rx="13" fill="#10B981" />
        <circle cx="235" cy="81" r="5" fill="#ffffff" />
        <path d="M233 81l1.5 1.5 2.5-2.5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="267" y="85" fill="#ffffff" fontSize="10.5" fontWeight="800" textAnchor="middle" fontFamily="sans-serif">98% MATCH</text>

        {/* Clause Rule Checklist */}
        <rect x="26" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
        <circle cx="40" cy="127" r="6" fill="#10B981" />
        <path d="M37.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="52" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Academic Marks ≥ 75%</text>
        <text x="52" y="136" fill="#6EE7B7" fontSize="8" fontFamily="sans-serif">Clause 3(a) Passed ✓</text>

        <rect x="176" y="110" width="138" height="34" rx="8" fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.12)" />
        <circle cx="190" cy="127" r="6" fill="#10B981" />
        <path d="M187.5 127l2 2 3.5-3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="202" y="125" fill="#ffffff" fontSize="9.5" fontWeight="600" fontFamily="sans-serif">Income ≤ ₹4,50,000</text>
        <text x="202" y="136" fill="#6EE7B7" fontSize="8" fontFamily="sans-serif">Clause 3(b) Passed ✓</text>

        {/* Sparkling stars */}
        <path d="M305 20l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4z" fill="#FDE047" />
        <path d="M22 165l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5 1.5-3z" fill="#FDE047" />
      </svg>
    </div>
  );
}
