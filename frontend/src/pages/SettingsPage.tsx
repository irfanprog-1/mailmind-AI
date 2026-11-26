import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Trash2,
  Unplug,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { UserPreferences } from '../types';

export default function SettingsPage() {
  const { gmailStatus, connectGoogle, disconnectGoogle, logout } = useAuth();
  const { pushToast } = useToast();
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<string | null>(null);
  const [dbTestResult, setDbTestResult] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    api.getSettings().then(setPrefs).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    try {
      const updated = await api.updateSettings(prefs);
      setPrefs(updated);
      pushToast('Preferences saved.', 'success');
    } catch (err: any) {
      pushToast(err?.message || 'Failed to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestAI = async () => {
    setAiTestResult('Testing AI provider...');
    const res = await api.testAI();
    setAiTestResult(res.message);
    pushToast(res.message, res.connected ? 'success' : 'error');
  };

  const handleTestDB = async () => {
    setDbTestResult('Testing database connection...');
    const res = await api.testDB();
    setDbTestResult(res.message);
    pushToast(res.message, res.connected ? 'success' : 'error');
  };

  const handleDeleteAccount = async () => {
    await api.deleteAccount();
    setConfirmDeleteOpen(false);
    pushToast('Account and stored data deleted.', 'info');
    await logout();
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-stone-950">
          Settings & Security
        </h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Manage Gmail OAuth permissions, AI provider preferences, sync schedule, and approval gates
        </p>
      </div>

      {/* Connected Gmail Card */}
      <div className="studio-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-stone-100 text-stone-800 flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-stone-950">
                Gmail Account Integration
              </h2>
              <p className="text-xs text-stone-500">
                {gmailStatus?.connected
                  ? `Connected to ${gmailStatus.email}`
                  : 'Connect your Google account for live inbox sync and drafts'}
              </p>
            </div>
          </div>

          {gmailStatus?.connected ? (
            <button
              onClick={async () => {
                await disconnectGoogle();
                pushToast('Gmail disconnected.', 'info');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100 transition active:scale-95"
            >
              <Unplug className="w-4 h-4" />
              Disconnect Gmail
            </button>
          ) : (
            <button onClick={connectGoogle} className="btn-primary text-xs py-2">
              <Mail className="w-4 h-4" />
              Connect Gmail with Google
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs pt-2">
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70">
            <p className="font-mono font-semibold text-stone-800">gmail.readonly</p>
            <p className="text-stone-500 mt-0.5">Reads inbox threads, unread status, and search queries.</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70">
            <p className="font-mono font-semibold text-stone-800">gmail.send</p>
            <p className="text-stone-500 mt-0.5">Sends replies ONLY after explicit user confirmation.</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70">
            <p className="font-mono font-semibold text-stone-800">gmail.modify</p>
            <p className="text-stone-500 mt-0.5">Saves drafts, applies labels, and archives on approval.</p>
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      {prefs && (
        <form onSubmit={handleSave} className="studio-card p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-stone-950 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#1E3A8A]" />
              AI Model & Synchronization Preferences
            </h2>
            <button type="button" onClick={handleTestAI} className="btn-secondary text-xs py-1.5 px-3">
              Test AI Connection
            </button>
          </div>

          {aiTestResult && (
            <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200 text-xs text-stone-700">
              {aiTestResult}
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                AI Provider
              </label>
              <select
                value={prefs.ai_provider}
                onChange={(e) =>
                  setPrefs({ ...prefs, ai_provider: e.target.value as 'gemini' | 'openai' })
                }
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Model Override (Optional)
              </label>
              <input
                type="text"
                value={prefs.ai_model}
                onChange={(e) => setPrefs({ ...prefs, ai_model: e.target.value })}
                placeholder="e.g. gemini-3.5-flash or gpt-4o-mini"
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Default Reply Tone
              </label>
              <select
                value={prefs.default_reply_tone}
                onChange={(e) =>
                  setPrefs({ ...prefs, default_reply_tone: e.target.value as any })
                }
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
              >
                <option value="Professional">Professional</option>
                <option value="Friendly">Friendly</option>
                <option value="Formal">Formal</option>
                <option value="Short and concise">Short and concise</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70 cursor-pointer">
              <span className="text-xs font-medium text-stone-700">
                Automatic background Gmail sync
              </span>
              <input
                type="checkbox"
                checked={prefs.auto_sync_enabled}
                onChange={(e) =>
                  setPrefs({ ...prefs, auto_sync_enabled: e.target.checked })
                }
              />
            </label>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70">
              <span className="text-xs font-medium text-stone-700">Sync interval (minutes)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={prefs.sync_interval_minutes}
                onChange={(e) =>
                  setPrefs({ ...prefs, sync_interval_minutes: Number(e.target.value) || 5 })
                }
                className="w-20 px-2 py-1 text-xs border border-stone-200 rounded-lg bg-white"
              />
            </div>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70 cursor-pointer">
              <span className="text-xs font-medium text-stone-700">
                Notify on high-priority emails
              </span>
              <input
                type="checkbox"
                checked={prefs.notify_high_priority}
                onChange={(e) =>
                  setPrefs({ ...prefs, notify_high_priority: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70 cursor-pointer">
              <span className="text-xs font-medium text-stone-700">
                Notify on upcoming deadlines
              </span>
              <input
                type="checkbox"
                checked={prefs.notify_deadlines}
                onChange={(e) =>
                  setPrefs({ ...prefs, notify_deadlines: e.target.checked })
                }
              />
            </label>
          </div>

          <div className="pt-2 border-t border-stone-100 space-y-3">
            <h3 className="font-display font-bold text-sm text-stone-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Approval & Privacy Controls
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-emerald-900">Confirm before Send</p>
                  <p className="text-[11px] text-emerald-700">Always enforced</p>
                </div>
                <Lock className="w-4 h-4 text-emerald-700" />
              </div>
              <label className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200 flex items-center justify-between cursor-pointer">
                <span className="text-xs font-medium text-stone-700">Confirm before Archive</span>
                <input
                  type="checkbox"
                  checked={prefs.confirm_before_archive}
                  onChange={(e) =>
                    setPrefs({ ...prefs, confirm_before_archive: e.target.checked })
                  }
                />
              </label>
              <label className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200 flex items-center justify-between cursor-pointer">
                <span className="text-xs font-medium text-stone-700">Confirm before Label</span>
                <input
                  type="checkbox"
                  checked={prefs.confirm_before_label}
                  onChange={(e) =>
                    setPrefs({ ...prefs, confirm_before_label: e.target.checked })
                  }
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary px-5">
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      )}

      {/* Database & Data Controls */}
      <div className="studio-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#1E3A8A]" />
            <div>
              <h2 className="font-display font-bold text-base text-stone-950">
                Database & Data Privacy
              </h2>
              <p className="text-xs text-stone-500">
                Row-Level Security isolated storage • Encrypted OAuth credentials
              </p>
            </div>
          </div>
          <button onClick={handleTestDB} className="btn-secondary text-xs py-1.5 px-3">
            Test DB Connection
          </button>
        </div>

        {dbTestResult && (
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200 text-xs text-stone-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {dbTestResult}
          </div>
        )}

        <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-rose-700">Delete Account & All Data</p>
            <p className="text-xs text-stone-500">
              Permanently removes your profile, synced emails, tasks, and encrypted tokens.
            </p>
          </div>
          <button
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition active:scale-95"
          >
            <Trash2 className="w-4 h-4" />
            Delete Data
          </button>
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevated border border-stone-200 space-y-4">
            <h3 className="font-display font-bold text-lg text-rose-700">
              Delete Account & Stored Data?
            </h3>
            <p className="text-sm text-stone-600">
              This action permanently deletes your profile, emails, tasks, and agent history from MailMind.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDeleteOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
