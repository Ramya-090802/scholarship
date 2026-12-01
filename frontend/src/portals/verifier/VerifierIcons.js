import React from 'react';

export const VerifierLogo = () => (
  <svg width="34" height="34" viewBox="0 0 128 128" aria-hidden="true">
    <rect width="128" height="128" rx="28" fill="#4338ca" />
    <path d="M38 62v20c0 9 12 15 26 15s26-6 26-15V62L64 76z" fill="#fff" fillOpacity=".82" />
    <path d="M64 24 114 49 64 74 14 49z" fill="#fff" />
    <path d="M51 49l10 9 17-17" fill="none" stroke="#4338ca" strokeWidth="7" strokeLinecap="round" />
    <path d="M110 51v30" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
    <circle cx="110" cy="87" r="7" fill="#f59e0b" />
  </svg>
);

export const Icon = ({ d, size = 18, stroke = 'currentColor', fill = 'none', sw = 2 }) => (
  <svg
    width={size}
    height={size}
    fill={fill}
    stroke={stroke}
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    {Array.isArray(d) ? d.map((p, i) => <path key={i} d={p} />) : <path d={d} />}
  </svg>
);

export const Icons = {
  queue: <Icon d={['M4 6h16M4 12h16M4 18h7']} />,
  mywork: <Icon d={['M9 11l3 3L22 4', 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11']} />,
  settings: <Icon d={['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z']} />,
  check: <Icon d="M20 6L9 17l-5-5" />,
  x: <Icon d={['M18 6L6 18', 'M6 6l12 12']} />,
  reupload: <Icon d={['M1 4v6h6', 'M3.51 15a9 9 0 1 0 2.13-9.36L1 10']} />,
  signout: <Icon d={['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9']} />,
  menu: <Icon d={['M3 12h18', 'M3 6h18', 'M3 18h18']} />,
  clock: <Icon d={['M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2z', 'M12 6v6l4 2']} />,
  doc: <Icon d={['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6']} />,
  alert: <Icon d={['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01']} />,
  chevLeft: <Icon d="M15 18l-6-6 6-6" />,
  chevRight: <Icon d="M9 18l6-6-6-6" />,
  zoomIn: <Icon d={['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35', 'M11 8v6', 'M8 11h6']} />,
};
