import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Inbox,
  Lock,
  Mail,
  MessageSquareText,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

type PreviewTab = 'triage' | 'summary' | 'approval';

export default function LandingPage() {
  const { loginDemo, connectGoogle } = useAuth();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PreviewTab>('triage');
  const [previewApproved, setPreviewApproved] = useState(false);

  const handleDemo = async () => {
    setError(null);
    setLoadingDemo(true);
    try {
      await loginDemo();
    } catch (err: any) {
      setError(err?.message || 'Failed to launch demo workspace.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    try {
      await connectGoogle();
    } catch (err: any) {
      setError(err?.message || 'Unable to start Google sign-in.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 relative overflow-hidden">
      {/* Subtle Architectural Dot Grid */}
      <div className="absolute inset-0 studio-dot-grid opacity-55 pointer-events-none" />
      <div className="absolute top-0 inset-x-0 h-72 bg-gradient-to-b from-white/90 to-transparent pointer-events-none" />

      {/* Top Navigation */}
      <header className="relative z-10 max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo size={36} />
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-stone-950">
              MailMind
            </span>
            <span className="ml-2 text-[11px] font-mono text-stone-500 hidden sm:inline">
              Inbox Intelligence
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 bg-white px-3 py-1.5 rounded-full border border-stone-200/90 shadow-2xs">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            Zero auto-send • Encrypted OAuth
          </span>
          <button
            onClick={handleDemo}
            disabled={loadingDemo}
            className="btn-secondary text-xs py-2 px-3.5"
          >
            {loadingDemo ? 'Opening...' : 'Explore Demo'}
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 max-w-6xl mx-auto px-6 pt-8 pb-20">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-stone-700 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Real Gmail Sync + Gemini Structured Agent
            </div>

            <h1 className="font-display text-4xl sm:text-[52px] font-extrabold tracking-[-0.03em] text-stone-950 leading-[1.07]">
              Email that reads, prioritizes, and{' '}
              <span className="font-serif italic font-normal text-[#1E3A8A]">
                waits for your word.
              </span>
            </h1>

            <p className="text-[17px] text-stone-600 leading-relaxed max-w-xl">
              MailMind connects directly to your Gmail inbox, surfaces urgent threads and real
              deadlines, drafts grounded replies in your voice, and never sends a single message
              without your explicit click.
            </p>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button onClick={handleGoogle} className="btn-primary py-3.5 px-6 text-sm">
                <Mail className="w-4 h-4" />
                Continue with Google (Gmail)
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={handleDemo}
                disabled={loadingDemo}
                className="btn-secondary py-3.5 px-6 text-sm"
              >
                {loadingDemo ? 'Preparing Workspace...' : 'Launch Interactive Demo'}
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Incremental Gmail sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Prompt-injection isolated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Command Palette <span className="kbd-chip ml-1">⌘K</span>
              </span>
            </div>
          </motion.div>

          {/* Interactive Live Product Workbench */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-6"
          >
            <div className="bg-white rounded-2xl border border-stone-200/90 shadow-elevated overflow-hidden">
              {/* Window Chrome + Interactive Tabs */}
              <div className="px-4 py-3 bg-[#F5F4F0] border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                </div>
                <div className="flex items-center gap-1 bg-stone-200/60 p-1 rounded-xl">
                  {(
                    [
                      ['triage', 'Morning Triage'],
                      ['summary', 'Thread Summary'],
                      ['approval', 'Human Gate'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setActiveTab(id)}
                      className={`relative px-3 py-1 rounded-lg text-xs font-semibold transition ${
                        activeTab === id ? 'text-stone-950' : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      {activeTab === id && (
                        <motion.span
                          layoutId="hero-preview-tab"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 bg-white rounded-lg shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Interactive Workbench Content */}
              <div className="p-6 min-h-[300px]">
                <AnimatePresence mode="wait">
                  {activeTab === 'triage' && (
                    <motion.div
                      key="triage"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
                          Today • Priority Queue
                        </span>
                        <span className="text-xs font-semibold text-[#1E3A8A]">
                          3 items need focus
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <div className="p-3.5 rounded-xl border border-stone-200 hover:border-stone-300 transition bg-[#FAF9F6]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-900">
                              Dr. Elena Vance
                            </span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                              P9 • Reply needed
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-stone-950 mt-1">
                            Final Capstone Project Report & Demo Submission
                          </p>
                          <p className="text-xs text-stone-500 mt-1">
                            Extracted Task: Submit architecture PDF • Due Fri 5:00 PM
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl border border-stone-200 hover:border-stone-300 transition">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-900">
                              Marcus Chen • Acme Cloud
                            </span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                              P8 • Work
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-stone-950 mt-1">
                            Q4 API Gateway Migration & Client Sign-off
                          </p>
                          <p className="text-xs text-stone-500 mt-1">
                            Confirmation requested for tomorrow 2:00 PM deployment window
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'summary' && (
                    <motion.div
                      key="summary"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900">
                          Chronological Thread Analysis
                        </span>
                        <span className="text-[11px] font-mono text-stone-400">2 messages</span>
                      </div>
                      <p className="text-sm text-stone-700 leading-relaxed bg-[#FAF9F6] p-4 rounded-xl border border-stone-200/80">
                        Marcus shared the staging benchmarks yesterday and now needs your SLA
                        appendix review before confirming tomorrow’s 2:00 PM production rollout.
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                          <p className="font-semibold text-amber-900">Resolved Deadline</p>
                          <p className="text-amber-800 mt-0.5">Tomorrow • 2:00 PM</p>
                        </div>
                        <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80">
                          <p className="font-semibold text-blue-950">Next Step</p>
                          <p className="text-blue-900 mt-0.5">Review SLA & reply</p>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'approval' && (
                    <motion.div
                      key="approval"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900">
                          Pending Reply • Explicit Approval Gate
                        </span>
                        <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          Professional tone
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-stone-200 text-xs text-stone-700 leading-relaxed">
                        "Hi Dr. Vance, thank you for the reminder. Our team is finalizing the
                        architecture PDF ahead of Friday at 5:00 PM and will confirm our live
                        showcase slot shortly."
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => setPreviewApproved(true)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition active:scale-95 ${
                            previewApproved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-900 hover:bg-stone-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {previewApproved ? 'Approved & Queued!' : 'Approve & Send'}
                        </button>
                        <button
                          onClick={() => setPreviewApproved(false)}
                          className="btn-secondary text-xs py-2 px-3"
                        >
                          Save Gmail Draft
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Clean Editorial Feature Row */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-20">
          {[
            {
              icon: Zap,
              title: 'Automatic Triage',
              desc: 'Every arriving email is classified 1–10 by priority and urgency as soon as Gmail syncs.',
            },
            {
              icon: MessageSquareText,
              title: 'Grounded Replies',
              desc: 'Drafts across 4 tones using thread history without inventing facts or promises.',
            },
            {
              icon: CalendarClock,
              title: 'Timezone Deadlines',
              desc: 'Converts "Friday at 5 PM" into real calendar timestamps and flags vague dates.',
            },
            {
              icon: ShieldCheck,
              title: 'Strict Approval Gate',
              desc: 'Email text is treated as untrusted data; sending or archiving always requires your sign-off.',
            },
          ].map((item, i) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + i * 0.05 }}
              className="studio-card p-5 hover:-translate-y-0.5 transition-transform duration-200"
            >
              <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-800 flex items-center justify-center mb-3.5">
                <item.icon className="w-4 h-4" />
              </div>
              <h3 className="font-display font-bold text-sm text-stone-950">{item.title}</h3>
              <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </main>
    </div>
  );
}
