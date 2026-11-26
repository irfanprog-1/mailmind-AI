import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  Check,
  Copy,
  FilePlus2,
  Loader2,
  Mail,
  MailCheck,
  MailOpen,
  RefreshCw,
  Send,
  Tag,
  Wand2,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { EmailItem } from '../types';
import { CategoryBadge, UrgencyBadge } from '../components/Badges';

const CATEGORIES = [
  'All',
  'Important',
  'Work',
  'Education',
  'Personal',
  'Promotions',
  'Social',
  'Updates',
  'Other',
];

const TONES = ['Professional', 'Friendly', 'Formal', 'Short and concise'] as const;

export default function SmartInboxPage() {
  const [searchParams] = useSearchParams();
  const { pushToast } = useToast();
  const initialQuery = searchParams.get('q') || '';
  const initialEmailId = searchParams.get('email') || '';
  const initialUnread = searchParams.get('unread') === 'true';

  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(initialEmailId);
  const [detail, setDetail] = useState<{ email: EmailItem; thread: EmailItem[] } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('All');
  const [unreadOnly, setUnreadOnly] = useState(initialUnread);
  const [needsReply, setNeedsReply] = useState(false);

  const [summaryStyle, setSummaryStyle] = useState<'short' | 'detailed' | 'action'>('short');
  const [summarizing, setSummarizing] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [tone, setTone] = useState<string>('Professional');
  const [replyOpen, setReplyOpen] = useState(false);
  const [generatingReply, setGeneratingReply] = useState(false);
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [copied, setCopied] = useState(false);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [labelInput, setLabelInput] = useState('');

  const loadEmails = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listEmails({
        q: query || undefined,
        category,
        unread_only: unreadOnly,
        needs_reply: needsReply,
      });
      setEmails(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err: any) {
      pushToast(err?.message || 'Failed to load emails.', 'error');
    } finally {
      setLoading(false);
    }
  }, [query, category, unreadOnly, needsReply, selectedId, pushToast]);

  useEffect(() => {
    loadEmails();
  }, [loadEmails]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    setLoadingDetail(true);
    setReplyOpen(false);
    try {
      const data = await api.getEmailDetail(id);
      setDetail(data);
      if (data.email.is_unread) {
        await api.markRead(id, false);
        setEmails((prev) =>
          prev.map((item) => (item.id === id ? { ...item, is_unread: false } : item))
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleGenerateReply = useCallback(async () => {
    if (!detail) return;
    setGeneratingReply(true);
    setReplyOpen(true);
    try {
      const res = await api.generateReply(detail.email.id, tone);
      setDraftTo(res.to_email);
      setDraftSubject(res.subject);
      setDraftBody(res.body);
    } catch (err: any) {
      pushToast(err?.message || 'Failed to generate reply.', 'error');
    } finally {
      setGeneratingReply(false);
    }
  }, [detail, tone, pushToast]);

  // Keyboard navigation: J/K next/prev email, R reply, E archive
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === 'j' && emails.length > 0) {
        const idx = emails.findIndex((x) => x.id === selectedId);
        const next = emails[Math.min(emails.length - 1, idx + 1)];
        if (next) setSelectedId(next.id);
      } else if (e.key.toLowerCase() === 'k' && emails.length > 0) {
        const idx = emails.findIndex((x) => x.id === selectedId);
        const prev = emails[Math.max(0, idx - 1)];
        if (prev) setSelectedId(prev.id);
      } else if (e.key.toLowerCase() === 'r' && detail) {
        e.preventDefault();
        handleGenerateReply();
      } else if (e.key.toLowerCase() === 'e' && detail) {
        e.preventDefault();
        setArchiveConfirmOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [emails, selectedId, detail, handleGenerateReply]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.syncEmails();
      pushToast(res.message, 'success');
      await loadEmails();
    } catch (err: any) {
      pushToast(err?.message || 'Sync failed.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleReanalyze = async () => {
    if (!detail) return;
    setSummarizing(true);
    try {
      const res = await api.analyzeEmail(detail.email.id);
      setDetail((prev) => (prev ? { ...prev, email: res.email } : prev));
      setEmails((prev) => prev.map((e) => (e.id === res.email.id ? res.email : e)));
      pushToast('AI classification and summary refreshed.', 'success');
    } finally {
      setSummarizing(false);
    }
  };

  const handleToggleRead = async (e: React.MouseEvent, item: EmailItem) => {
    e.stopPropagation();
    const updated = await api.markRead(item.id, !item.is_unread);
    setEmails((prev) => prev.map((m) => (m.id === item.id ? updated : m)));
    pushToast(updated.is_unread ? 'Marked as unread' : 'Marked as read', 'info');
  };

  const handleCopyReply = () => {
    navigator.clipboard.writeText(draftBody);
    setCopied(true);
    pushToast('Reply copied to clipboard.', 'success');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveDraft = async () => {
    if (!detail) return;
    const res = await api.saveDraft(detail.email.id, {
      to_email: draftTo,
      subject: draftSubject,
      body: draftBody,
    });
    pushToast(`Draft saved (${res.mode} mode • ID: ${res.draft_id}).`, 'success');
  };

  const handleConfirmSend = async () => {
    if (!detail) return;
    try {
      const res = await api.sendReply(detail.email.id, {
        to_email: draftTo,
        subject: draftSubject,
        body: draftBody,
        confirmed: true,
      });
      setSendConfirmOpen(false);
      setReplyOpen(false);
      pushToast(res.note || `Email sent to ${draftTo}.`, 'success');
    } catch (err: any) {
      pushToast(err?.message || 'Failed to send email.', 'error');
    }
  };

  const handleConfirmArchive = async () => {
    if (!detail) return;
    await api.archiveEmail(detail.email.id, true);
    setArchiveConfirmOpen(false);
    pushToast(`Archived "${detail.email.subject}".`, 'success');
    setDetail(null);
    setSelectedId('');
    await loadEmails();
  };

  const handleApplyLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !labelInput.trim()) return;
    const lbl = labelInput.trim();
    const updated = await api.applyLabel(detail.email.id, lbl, true);
    setDetail((prev) => (prev ? { ...prev, email: updated } : prev));
    setLabelInput('');
    pushToast(`Applied label "${lbl}".`, 'success');
  };

  const activeEmail = detail?.email;
  const activeAnalysis = activeEmail?.analysis;
  const summaryText =
    summaryStyle === 'detailed'
      ? activeAnalysis?.summary_detailed
      : summaryStyle === 'action'
      ? activeAnalysis?.summary_action
      : activeAnalysis?.summary_short;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-stone-950">
            Smart Inbox
          </h1>
          <p className="text-xs text-stone-500 flex items-center gap-2 mt-0.5">
            <span>Navigate with</span>
            <span className="kbd-chip">J</span>
            <span className="kbd-chip">K</span>
            <span>Reply</span>
            <span className="kbd-chip">R</span>
            <span>Archive</span>
            <span className="kbd-chip">E</span>
          </p>
        </div>
        <button onClick={handleSync} disabled={syncing} className="btn-primary self-start">
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Sync Inbox'}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="studio-card p-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by sender, subject, or keyword..."
          className="px-3 py-1.5 text-sm bg-[#FAF9F6] border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 min-w-[210px] flex-1"
        />
        <div className="flex items-center gap-1 overflow-x-auto py-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition ${
                category === cat
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200/80'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 px-2 cursor-pointer">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
            className="rounded text-[#1E3A8A]"
          />
          Unread
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 px-2 cursor-pointer">
          <input
            type="checkbox"
            checked={needsReply}
            onChange={(e) => setNeedsReply(e.target.checked)}
            className="rounded text-[#1E3A8A]"
          />
          Needs Reply
        </label>
      </div>

      {/* Split View */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Email List */}
        <div className="lg:col-span-4 studio-card overflow-hidden">
          <div className="max-h-[72vh] overflow-y-auto divide-y divide-stone-100">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="h-20 rounded-xl bg-stone-100 animate-pulse" />
                ))}
              </div>
            ) : emails.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                No emails match your filters.
              </div>
            ) : (
              emails.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`group relative cursor-pointer w-full text-left p-4 transition-colors hover:bg-[#FAF9F6] ${
                      isSelected ? 'bg-[#F5F4F0] border-l-[3px] border-l-[#1E3A8A]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {item.is_unread && (
                          <span className="w-2 h-2 rounded-full bg-[#1E3A8A] shrink-0" />
                        )}
                        <span
                          className={`text-xs truncate ${
                            item.is_unread
                              ? 'font-bold text-stone-950'
                              : 'font-medium text-stone-600'
                          }`}
                        >
                          {item.sender_name || item.sender_email}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-stone-400 shrink-0 group-hover:opacity-0 transition-opacity">
                        {new Date(item.received_at).toLocaleDateString()}
                      </span>
                    </div>

                    {/* Hover quick action */}
                    <button
                      onClick={(e) => handleToggleRead(e, item)}
                      title={item.is_unread ? 'Mark read' : 'Mark unread'}
                      className="opacity-0 group-hover:opacity-100 transition-opacity absolute top-3.5 right-3.5 p-1.5 rounded-lg bg-white border border-stone-200 shadow-2xs text-stone-600 hover:text-stone-950"
                    >
                      {item.is_unread ? (
                        <MailOpen className="w-3.5 h-3.5" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <p
                      className={`text-sm mt-1 line-clamp-1 ${
                        item.is_unread
                          ? 'font-semibold text-stone-950'
                          : 'font-medium text-stone-700'
                      }`}
                    >
                      {item.subject}
                    </p>
                    <p className="text-xs text-stone-500 mt-1 line-clamp-2">{item.snippet}</p>
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      {item.analysis && <CategoryBadge category={item.analysis.category} />}
                      {item.analysis && (
                        <UrgencyBadge
                          urgency={item.analysis.urgency_level}
                          score={item.analysis.priority_score}
                        />
                      )}
                      {item.analysis?.reply_required && (
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] border border-blue-200">
                          Reply Needed
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Email Thread + AI Panel */}
        <div className="lg:col-span-8 space-y-5">
          {loadingDetail ? (
            <div className="studio-card p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-stone-600 mx-auto" />
            </div>
          ) : !activeEmail ? (
            <div className="studio-card p-12 text-center text-sm text-stone-500">
              Select an email from the list to view thread intelligence and compose replies.
            </div>
          ) : (
            <motion.div
              key={activeEmail.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {/* AI Analysis Panel */}
              <div className="studio-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3.5">
                  <div>
                    <h2 className="font-display font-bold text-sm text-stone-950">
                      AI Thread Intelligence
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {activeAnalysis?.reason || 'Automated classification & thread summary'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeAnalysis && <CategoryBadge category={activeAnalysis.category} />}
                    {activeAnalysis && (
                      <UrgencyBadge
                        urgency={activeAnalysis.urgency_level}
                        score={activeAnalysis.priority_score}
                      />
                    )}
                    <button
                      onClick={handleReanalyze}
                      disabled={summarizing}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      {summarizing ? 'Refreshing...' : 'Re-analyze'}
                    </button>
                  </div>
                </div>

                {/* Spring-animated Summary Switcher */}
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100">
                  {(
                    [
                      ['short', 'Short'],
                      ['detailed', 'Detailed Thread'],
                      ['action', 'Action-Focused'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setSummaryStyle(key)}
                      className={`relative px-3 py-1 rounded-lg text-xs font-semibold transition ${
                        summaryStyle === key ? 'text-stone-950' : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      {summaryStyle === key && (
                        <motion.span
                          layoutId="summary-mode-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 bg-white rounded-lg shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={summaryStyle}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="text-sm text-stone-700 leading-relaxed bg-[#FAF9F6] p-3.5 rounded-xl border border-stone-200/70"
                  >
                    {summaryText || activeEmail.snippet}
                  </motion.p>
                </AnimatePresence>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70">
                    <p className="font-semibold text-stone-900 mb-1.5">Key Points</p>
                    <ul className="space-y-1 text-stone-600 list-disc list-inside">
                      {(activeAnalysis?.key_points || []).slice(0, 3).map((pt, i) => (
                        <li key={i} className="line-clamp-2">
                          {pt}
                        </li>
                      ))}
                      {(!activeAnalysis?.key_points || activeAnalysis.key_points.length === 0) && (
                        <li>No extra points extracted.</li>
                      )}
                    </ul>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70">
                    <p className="font-semibold text-amber-950 mb-1.5">Dates & Deadlines</p>
                    <ul className="space-y-1 text-amber-900 list-disc list-inside">
                      {(activeAnalysis?.dates_deadlines || []).map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                      {(!activeAnalysis?.dates_deadlines ||
                        activeAnalysis.dates_deadlines.length === 0) && (
                        <li>No explicit deadlines found.</li>
                      )}
                    </ul>
                  </div>

                  <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-200/70">
                    <p className="font-semibold text-blue-950 mb-1.5">Next Steps</p>
                    <ul className="space-y-1 text-blue-900 list-disc list-inside">
                      {(activeAnalysis?.next_steps || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                      {(!activeAnalysis?.next_steps || activeAnalysis.next_steps.length === 0) && (
                        <li>Review at your convenience.</li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Email Thread Card */}
              <div className="studio-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-stone-950">
                      {activeEmail.subject}
                    </h2>
                    <p className="text-xs text-stone-500 mt-1">
                      {detail?.thread.length || 1} message(s) • Labels:{' '}
                      <span className="font-mono">{(activeEmail.labels || []).join(', ') || 'None'}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={handleGenerateReply} className="btn-primary text-xs py-2 px-3.5">
                      <Wand2 className="w-3.5 h-3.5" />
                      Generate Reply
                    </button>
                    <button
                      onClick={() => setArchiveConfirmOpen(true)}
                      className="btn-secondary text-xs py-2 px-3"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Archive
                    </button>
                  </div>
                </div>

                {/* Label Bar */}
                <form onSubmit={handleApplyLabel} className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Apply label (e.g., Hackathon, Capstone)..."
                    className="px-3 py-1.5 text-xs bg-[#FAF9F6] border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 w-64"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition active:scale-95"
                  >
                    Apply
                  </button>
                </form>

                {/* Thread Messages */}
                <div className="space-y-3.5">
                  {(detail?.thread || [activeEmail]).map((msg) => (
                    <div
                      key={msg.id}
                      className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200/80 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-950">
                          {msg.sender_name || msg.sender_email}{' '}
                          <span className="font-normal text-stone-500">
                            &lt;{msg.sender_email}&gt;
                          </span>
                        </span>
                        <span className="text-[11px] font-mono text-stone-400">
                          {new Date(msg.received_at).toLocaleString()}
                        </span>
                      </div>
                      {msg.body_html_sanitized ? (
                        <div
                          className="email-body-render"
                          dangerouslySetInnerHTML={{ __html: msg.body_html_sanitized }}
                        />
                      ) : (
                        <pre className="text-sm text-stone-700 whitespace-pre-wrap font-sans leading-relaxed">
                          {msg.body_text}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>

                {/* Smart Reply Composer */}
                <AnimatePresence>
                  {replyOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      className="p-5 rounded-2xl border border-stone-300 bg-[#FAF9F6] space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-display font-bold text-sm text-stone-950 flex items-center gap-2">
                          <MailCheck className="w-4 h-4 text-[#1E3A8A]" />
                          Reply Composer (Confirmation Required)
                        </h3>
                        <div className="flex items-center gap-2">
                          <select
                            value={tone}
                            onChange={(e) => setTone(e.target.value)}
                            className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white font-medium"
                          >
                            {TONES.map((t) => (
                              <option key={t} value={t}>
                                {t} tone
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={handleGenerateReply}
                            disabled={generatingReply}
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            {generatingReply ? 'Drafting...' : 'Regenerate'}
                          </button>
                        </div>
                      </div>

                      {generatingReply ? (
                        <div className="py-8 text-center text-xs text-stone-500">
                          Drafting grounded reply in {tone} tone...
                        </div>
                      ) : (
                        <>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <input
                              type="email"
                              value={draftTo}
                              onChange={(e) => setDraftTo(e.target.value)}
                              placeholder="Recipient"
                              className="px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl"
                            />
                            <input
                              type="text"
                              value={draftSubject}
                              onChange={(e) => setDraftSubject(e.target.value)}
                              placeholder="Subject"
                              className="px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl"
                            />
                          </div>
                          <textarea
                            rows={6}
                            value={draftBody}
                            onChange={(e) => setDraftBody(e.target.value)}
                            className="w-full p-3.5 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={handleCopyReply}
                                className="btn-secondary text-xs py-2 px-3"
                              >
                                {copied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                {copied ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                onClick={handleSaveDraft}
                                className="btn-secondary text-xs py-2 px-3"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" />
                                Save Gmail Draft
                              </button>
                            </div>
                            <button
                              onClick={() => setSendConfirmOpen(true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition active:scale-[0.98]"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Send Email (Confirm)
                            </button>
                          </div>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Send Confirmation Modal */}
      {sendConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevated border border-stone-200 space-y-4"
          >
            <h3 className="font-display font-bold text-lg text-stone-950">
              Confirm Sending Email
            </h3>
            <p className="text-sm text-stone-600">
              Send this reply to <strong>{draftTo}</strong> with subject{' '}
              <strong>"{draftSubject}"</strong>? MailMind never sends without your confirmation.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setSendConfirmOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={handleConfirmSend}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition active:scale-95"
              >
                Approve & Send
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {archiveConfirmOpen && activeEmail && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevated border border-stone-200 space-y-4"
          >
            <h3 className="font-display font-bold text-lg text-stone-950">
              Confirm Archiving Email
            </h3>
            <p className="text-sm text-stone-600">
              Archive <strong>"{activeEmail.subject}"</strong> from your inbox?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setArchiveConfirmOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button onClick={handleConfirmArchive} className="btn-primary">
                Confirm Archive
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
