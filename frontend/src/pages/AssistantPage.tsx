import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { AgentConversation, AgentMessage } from '../types';

const SUGGESTED_PROMPTS = [
  'Summarize my unread emails.',
  'Which emails need a reply?',
  'Show me my upcoming deadlines.',
  'Find all emails about my hackathon.',
  'Draft a reply to the latest project email.',
  'Organize my inbox.',
];

export default function AssistantPage() {
  const { pushToast } = useToast();
  const [conversations, setConversations] = useState<AgentConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Editable draft overrides per message_id
  const [editedDrafts, setEditedDrafts] = useState<
    Record<string, { subject: string; body: string }>
  >({});

  useEffect(() => {
    api
      .listConversations()
      .then((list) => {
        setConversations(list);
        if (list.length > 0) {
          setActiveConvId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    api
      .getConversationMessages(activeConvId)
      .then(setMessages)
      .catch(() => {});
  }, [activeConvId]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;
    setInput('');
    setSending(true);

    const optimisticUserMsg: AgentMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: trimmed,
      tool_calls: [],
      pending_action: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await api.chatWithAgent(trimmed, activeConvId);
      if (!activeConvId) {
        setActiveConvId(res.conversation_id);
        const convs = await api.listConversations();
        setConversations(convs);
      }
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      pushToast(err?.message || 'Agent failed to respond.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDecision = async (msg: AgentMessage, approved: boolean) => {
    if (!msg.pending_action) return;
    const overrides = editedDrafts[msg.id];
    try {
      const res = await api.approveAgentAction({
        message_id: msg.id,
        action_id: msg.pending_action.action_id,
        approved,
        edited_payload: approved && overrides ? overrides : undefined,
      });
      setMessages((prev) =>
        prev
          .map((m) => (m.id === msg.id ? { ...m, pending_action: null } : m))
          .concat(res.message)
      );
      pushToast(
        approved ? 'Approved action executed.' : 'Action rejected — inbox unchanged.',
        approved ? 'success' : 'info'
      );
    } catch (err: any) {
      pushToast(err?.message || 'Action execution failed.', 'error');
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 h-[calc(100vh-140px)] min-h-[580px]">
      {/* Conversations List */}
      <div className="lg:col-span-3 studio-card p-4 flex flex-col">
        <button
          onClick={() => {
            setActiveConvId(null);
            setMessages([]);
          }}
          className="btn-primary w-full"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New Session
        </button>

        <p className="text-[11px] font-mono uppercase tracking-wider text-stone-400 mt-5 mb-2">
          History
        </p>
        <div className="flex-1 overflow-y-auto space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-stone-400 py-4 text-center">No sessions yet.</p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveConvId(c.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium truncate transition ${
                  activeConvId === c.id
                    ? 'bg-stone-900 text-white font-semibold'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {c.title}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Panel */}
      <div className="lg:col-span-9 studio-card flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-base text-stone-950">
                Conversational Email Agent
              </h1>
              <p className="text-xs text-stone-500">
                LangGraph multi-step tool execution • Explicit approval gate before external actions
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-800">
                <Bot className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-stone-950">
                  What should we handle in your inbox?
                </h2>
                <p className="text-sm text-stone-500 mt-1">
                  Search threads, review pending replies, check deadlines, or draft responses safely.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendPrompt(p)}
                    className="px-3.5 py-2 rounded-xl bg-[#FAF9F6] hover:bg-stone-100 border border-stone-200 text-xs font-medium text-stone-700 transition active:scale-[0.98]"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const pa = m.pending_action;
              const isSend = pa?.action_type === 'send_email';
              const draftEdit = editedDrafts[m.id] || {
                subject: pa?.payload?.subject || '',
                body: pa?.payload?.body || '',
              };

              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl p-4 space-y-3 ${
                      m.role === 'user'
                        ? 'bg-stone-900 text-white'
                        : 'bg-[#FAF9F6] border border-stone-200/90 text-stone-800'
                    }`}
                  >
                    {m.tool_calls && m.tool_calls.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.tool_calls.map((tc, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[11px] font-mono text-stone-600"
                          >
                            <Wrench className="w-3 h-3 text-[#1E3A8A]" />
                            {tc.tool}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</div>

                    {pa && (
                      <div className="p-4 rounded-xl bg-white border border-amber-300/80 space-y-3">
                        <div className="flex items-center gap-2 text-amber-900">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <p className="text-xs font-bold">{pa.title}</p>
                        </div>
                        <p className="text-xs text-stone-600">{pa.description}</p>

                        {isSend && (
                          <div className="space-y-2 pt-1">
                            <input
                              type="text"
                              value={draftEdit.subject}
                              onChange={(e) =>
                                setEditedDrafts((prev) => ({
                                  ...prev,
                                  [m.id]: { ...draftEdit, subject: e.target.value },
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs bg-[#FAF9F6] border border-stone-200 rounded-lg"
                              placeholder="Subject"
                            />
                            <textarea
                              rows={4}
                              value={draftEdit.body}
                              onChange={(e) =>
                                setEditedDrafts((prev) => ({
                                  ...prev,
                                  [m.id]: { ...draftEdit, body: e.target.value },
                                }))
                              }
                              className="w-full p-2.5 text-xs bg-[#FAF9F6] border border-stone-200 rounded-lg"
                            />
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => handleDecision(m, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition active:scale-95"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve & Execute
                          </button>
                          <button
                            onClick={() => handleDecision(m, false)}
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
              Agent is running tools and grounding its response...
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-4 border-t border-stone-100 bg-[#FAF9F6]/70 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask MailMind (e.g., 'Summarize my unread emails' or 'Draft a reply to the project email')..."
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button type="submit" disabled={sending || !input.trim()} className="btn-primary px-5">
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
