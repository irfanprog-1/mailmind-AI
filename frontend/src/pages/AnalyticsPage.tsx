import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { AnalyticsData } from '../types';

const COLORS = ['#1E3A8A', '#3B82F6', '#0D9488', '#D97706', '#E11D48', '#7C3AED', '#57534E'];

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getAnalytics()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid lg:grid-cols-2 gap-6">
        {[1, 2, 3, 4].map((k) => (
          <div key={k} className="h-72 rounded-2xl bg-stone-200/60 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="studio-card p-12 text-center text-sm text-stone-500">
        Analytics unavailable.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-stone-950">
          Inbox & Task Analytics
        </h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Computed directly from your stored emails, AI classifications, and extracted tasks
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="studio-card p-5">
          <h2 className="font-display font-bold text-base text-stone-950 mb-4">
            Emails Received Over Time (Last 7 Days)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.emails_over_time}>
                <defs>
                  <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A8A" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#1E3A8A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Emails"
                  stroke="#1E3A8A"
                  fillOpacity={1}
                  fill="url(#totalGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="important"
                  name="Important"
                  stroke="#E11D48"
                  fill="#FDA4AF"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="studio-card p-5">
          <h2 className="font-display font-bold text-base text-stone-950 mb-4">
            Category Distribution
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.category_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={86}
                  paddingAngle={3}
                >
                  {data.category_distribution.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="studio-card p-5">
          <h2 className="font-display font-bold text-base text-stone-950 mb-4">
            Priority & Read Breakdown
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...data.important_vs_normal, ...data.unread_vs_read]}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Emails" radius={[8, 8, 0, 0]}>
                  {[...data.important_vs_normal, ...data.unread_vs_read].map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="studio-card p-5">
          <h2 className="font-display font-bold text-base text-stone-950 mb-4">
            Tasks & Urgency Trends
          </h2>
          <div className="grid sm:grid-cols-2 gap-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.tasks_completed_vs_pending}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={66}
                >
                  <Cell fill="#0D9488" />
                  <Cell fill="#D97706" />
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.activity_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="urgency" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Emails" fill="#1E3A8A" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
