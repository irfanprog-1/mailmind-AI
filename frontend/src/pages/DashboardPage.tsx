import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckSquare,
  Inbox,
  MailWarning,
  MessageSquareReply,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { DailyBriefing } from '../types';
import { CategoryBadge, UrgencyBadge } from '../components/Badges';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadBriefing = async () => {
    setLoading(true);
    try {
      const data = await api.getBriefing();
      setBriefing(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBriefing();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.syncEmails();
      pushToast(res.message, 'success');
      await loadBriefing();
    } catch (err: any) {
      pushToast(err?.message || 'Sync failed.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const statCards = [
    {
      label: 'Total Inbox',
      value: briefing?.total_emails ?? 0,
      icon: Inbox,
      accent: 'text-stone-700 bg-stone-100',
    },
    {
      label: 'Unread',
      value: briefing?.unread_emails ?? 0,
      icon: MailWarning,
      accent: 'text-blue-700 bg-blue-50',
    },
    {
      label: 'High Priority',
      value: briefing?.important_emails ?? 0,
      icon: AlertTriangle,
      accent: 'text-rose-700 bg-rose-50',
    },
    {
      label: 'Replies Needed',
      value: briefing?.pending_replies ?? 0,
      icon: MessageSquareReply,
      accent: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Deadlines',
      value: briefing?.upcoming_deadlines ?? 0,
      icon: CalendarClock,
      accent: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Tasks Tracked',
      value: briefing?.tasks_extracted ?? 0,
      icon: CheckSquare,
      accent: 'text-emerald-700 bg-emerald-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-stone-400">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 mt-0.5">
            {getGreeting()}.{' '}
            <span className="font-serif italic font-normal text-stone-600">
              Here is your inbox brief.
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={() => navigate('/assistant')} className="btn-secondary">
            <Bot className="w-4 h-4 text-[#1E3A8A]" />
            Ask Assistant
          </button>
          <button onClick={handleSync} disabled={syncing} className="btn-primary">
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync & Analyze'}
          </button>
        </div>
      </div>

      {/* Editorial AI Briefing Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-stone-950 text-white rounded-2xl p-6 sm:p-7 shadow-elevated relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-mono tracking-wide text-stone-200">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  briefing?.mode === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {briefing?.mode === 'live' ? 'LIVE GMAIL INTELLIGENCE' : 'DEMO WORKSPACE'}
            </div>
            {loading ? (
              <div className="h-12 w-full max-w-xl bg-white/10 rounded-xl animate-pulse" />
            ) : (
              <p className="text-base sm:text-lg font-medium text-stone-100 leading-relaxed">
                {briefing?.briefing_text || 'Your inbox is clear.'}
              </p>
            )}
          </div>
          <button
            onClick={() => navigate('/inbox')}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-stone-950 font-semibold text-sm hover:bg-stone-100 transition active:scale-[0.98]"
          >
            Open Smart Inbox
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {statCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            className="studio-card p-4 hover:-translate-y-0.5 transition-transform duration-150"
          >
            <div className={`w-8 h-8 rounded-lg ${card.accent} flex items-center justify-center mb-3`}>
              <card.icon className="w-4 h-4" />
            </div>
            <p className="text-2xl font-display font-bold text-stone-950">{card.value}</p>
            <p className="text-xs font-medium text-stone-500 mt-0.5">{card.label}</p>
          </motion.div>
        ))}
      </div>

      {/* Top 3 Attention Emails */}
      <div className="studio-card p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display font-bold text-lg text-stone-950">
              Top 3 Emails Requiring Attention
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Scored by urgency, deadline proximity, and whether a reply is waiting
            </p>
          </div>
          <button
            onClick={() => navigate('/inbox')}
            className="text-xs font-semibold text-[#1E3A8A] hover:underline"
          >
            See all messages →
          </button>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-3 gap-4">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-44 rounded-xl bg-stone-100 animate-pulse" />
            ))}
          </div>
        ) : !briefing || briefing.top_attention_emails.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-500">
            No emails in your workspace yet. Click <strong>Sync & Analyze</strong> above to fetch your Gmail inbox.
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-4">
            {briefing.top_attention_emails.map((email) => {
              const score = email.analysis?.priority_score ?? 5;
              return (
                <div
                  key={email.id}
                  onClick={() => navigate(`/inbox?email=${email.id}`)}
                  className="group cursor-pointer p-4 rounded-xl border border-stone-200/90 bg-[#FAF9F6]/60 hover:bg-white hover:border-stone-300 hover:shadow-card transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <CategoryBadge category={email.analysis?.category || 'Other'} />
                      <UrgencyBadge
                        urgency={email.analysis?.urgency_level || 'Medium'}
                        score={score}
                      />
                    </div>
                    <h3 className="font-semibold text-sm text-stone-950 line-clamp-2 group-hover:text-[#1E3A8A] transition-colors">
                      {email.subject}
                    </h3>
                    <p className="text-xs text-stone-500 truncate">
                      {email.sender_name || email.sender_email}
                    </p>
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {email.analysis?.summary_short || email.snippet}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-stone-200/70">
                    <div className="w-full h-1 bg-stone-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A8A] rounded-full transition-all"
                        style={{ width: `${score * 10}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-stone-700">
                        {email.analysis?.reply_required ? 'Reply expected' : 'Review item'}
                      </span>
                      <span className="font-mono text-stone-400 group-hover:text-[#1E3A8A] transition-colors">
                        Open →
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
