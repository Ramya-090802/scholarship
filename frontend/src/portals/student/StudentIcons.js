import React from 'react';

export const StudentLogo = () => (
  <svg width="34" height="34" viewBox="0 0 128 128" aria-hidden="true">
    <rect width="128" height="128" rx="28" fill="#1d4ed8" />
    <path d="M38 62v20c0 9 12 15 26 15s26-6 26-15V62L64 76z" fill="#fff" fillOpacity=".82" />
    <path d="M64 24 114 49 64 74 14 49z" fill="#fff" />
    <path d="M51 49l10 9 17-17" fill="none" stroke="#1d4ed8" strokeWidth="7" strokeLinecap="round" />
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
  overview: <Icon d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  profile: <Icon d={['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z']} />,
  scholarships: <Icon d={['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z']} />,
  applications: <Icon d={['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8']} />,
  documents: <Icon d={['M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z', 'M13 2v7h7']} />,
  notifications: <Icon d={['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']} />,
  ask: <Icon d={['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z']} />,
  signout: <Icon d={['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9']} />,
  search: <Icon d={['M21 21l-4.35-4.35', 'M11 19A8 8 0 1 0 11 3a8 8 0 0 0 0 16z']} />,
  clock: <Icon d={['M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2z', 'M12 6v6l4 2']} />,
  check: <Icon d="M20 6L9 17l-5-5" />,
  bell: <Icon d={['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']} />,
  upload: <Icon d={['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12']} />,
  download: <Icon d={['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3']} />,
  trash: <Icon d={['M3 6h18', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2']} />,
  send: <Icon d={['M22 2L11 13', 'M22 2L15 22l-4-9-9-4z']} />,
  chevdown: <Icon d="M6 9l6 6 6-6" />,
  chevright: <Icon d="M9 18l6-6-6-6" />,
  menu: <Icon d={['M3 12h18', 'M3 6h18', 'M3 18h18']} />,
  x: <Icon d={['M18 6L6 18', 'M6 6l12 12']} />,
};

export function MatchBadge({ pct }) {
  const safePct = Math.round(Number(pct) || 0);
  const color =
    safePct > 70
      ? 'bg-emerald-100 text-emerald-800'
      : safePct >= 40
      ? 'bg-amber-100 text-amber-800'
      : 'bg-rose-100 text-rose-800';
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${color}`}>
      {safePct}% match
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    draft: ['bg-slate-100 text-slate-700', 'Draft'],
    submitted: ['bg-blue-100 text-blue-800', 'Submitted'],
    under_review: ['bg-amber-100 text-amber-800', 'Under review'],
    needs_action: ['bg-orange-100 text-orange-800', 'Needs action'],
    approved: ['bg-emerald-100 text-emerald-800', 'Approved'],
    rejected: ['bg-rose-100 text-rose-800', 'Rejected'],
  };
  const [cls, label] = map[status] || ['bg-slate-100 text-slate-700', status];
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {status === 'needs_action' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping" />}
      {label}
    </span>
  );
}

export function DecisionBadge({ status }) {
  if (status === 'eligible') {
    return <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Eligible</span>;
  }
  if (status === 'almost_eligible') {
    return <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Almost eligible</span>;
  }
  if (status === 'incomplete') {
    return <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Complete profile</span>;
  }
  return <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">{status || 'Reviewing'}</span>;
}

export function formatAmount(amount, period) {
  if (amount === undefined || amount === null) return '₹50,000/year';
  const num = typeof amount === 'number' ? `₹${amount.toLocaleString('en-IN')}` : String(amount);
  if (!period || period === 'one_time') return num;
  return `${num}/${period}`;
}
