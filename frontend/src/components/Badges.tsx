import React from 'react';

const CATEGORY_STYLES: Record<string, string> = {
  Important: 'bg-rose-50 text-rose-700 border-rose-200',
  Work: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Education: 'bg-violet-50 text-violet-700 border-violet-200',
  Personal: 'bg-sky-50 text-sky-700 border-sky-200',
  Promotions: 'bg-amber-50 text-amber-700 border-amber-200',
  Social: 'bg-pink-50 text-pink-700 border-pink-200',
  Updates: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

const URGENCY_STYLES: Record<string, string> = {
  High: 'bg-red-50 text-red-700 border-red-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function CategoryBadge({ category }: { category: string }) {
  const cls = CATEGORY_STYLES[category] || CATEGORY_STYLES.Other;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {category}
    </span>
  );
}

export function UrgencyBadge({ urgency, score }: { urgency: string; score?: number }) {
  const cls = URGENCY_STYLES[urgency] || URGENCY_STYLES.Medium;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {urgency}
      {typeof score === 'number' && <span className="opacity-75">({score}/10)</span>}
    </span>
  );
}
