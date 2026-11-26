import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bot,
  CheckSquare,
  CornerDownLeft,
  Inbox,
  LayoutDashboard,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const actions = useMemo(
    () => [
      {
        id: 'dash',
        label: 'Go to Daily Briefing',
        hint: 'Dashboard',
        icon: LayoutDashboard,
        run: () => navigate('/'),
      },
      {
        id: 'inbox',
        label: 'Open Smart Inbox',
        hint: 'All triaged emails',
        icon: Inbox,
        run: () => navigate('/inbox'),
      },
      {
        id: 'unread',
        label: 'Filter Unread Emails',
        hint: 'Smart Inbox',
        icon: Inbox,
        run: () => navigate('/inbox?unread=true'),
      },
      {
        id: 'assistant',
        label: 'Ask Conversational AI Agent',
        hint: 'LangGraph Copilot',
        icon: Bot,
        run: () => navigate('/assistant'),
      },
      {
        id: 'tasks',
        label: 'View Tasks & Deadlines',
        hint: 'Extracted obligations',
        icon: CheckSquare,
        run: () => navigate('/tasks'),
      },
      {
        id: 'analytics',
        label: 'Open Inbox Analytics',
        hint: 'Charts & trends',
        icon: BarChart3,
        run: () => navigate('/analytics'),
      },
      {
        id: 'settings',
        label: 'Settings & Gmail OAuth',
        hint: 'Preferences',
        icon: Settings,
        run: () => navigate('/settings'),
      },
      {
        id: 'sync',
        label: 'Sync & Analyze Inbox Now',
        hint: 'Run Automatic Agent',
        icon: RefreshCw,
        run: async () => {
          try {
            const res = await api.syncEmails();
            pushToast(res.message, 'success');
          } catch (err: any) {
            pushToast(err?.message || 'Sync failed', 'error');
          }
        },
      },
    ],
    [navigate, pushToast]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, selectedIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[14vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-stone-950/35 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-elevated overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-100">
              <Search className="w-4 h-4 text-stone-400" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command or search destination..."
                className="flex-1 text-sm bg-transparent focus:outline-none text-stone-900 placeholder:text-stone-400"
              />
              <span className="kbd-chip">ESC</span>
            </div>

            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-400">No matching commands.</p>
              ) : (
                filtered.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition ${
                      idx === selectedIdx
                        ? 'bg-stone-100 text-stone-950'
                        : 'text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon className="w-4 h-4 text-stone-500" />
                      <span className="text-sm font-medium">{item.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-stone-400">{item.hint}</span>
                      {idx === selectedIdx && <CornerDownLeft className="w-3.5 h-3.5 text-stone-400" />}
                    </div>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
