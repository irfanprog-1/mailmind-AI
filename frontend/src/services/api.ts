import type {
  AgentConversation,
  AgentMessage,
  AnalyticsData,
  AuthSession,
  DailyBriefing,
  EmailItem,
  GmailStatus,
  NotificationItem,
  SystemConfigStatus,
  TaskItem,
  UserPreferences,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

const TOKEN_STORAGE_KEY = 'mailmind_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) message = data.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getConfigStatus: () => request<SystemConfigStatus>('/auth/config-status'),
  demoLogin: () => request<AuthSession>('/auth/demo-login', { method: 'POST' }),
  getGoogleAuthUrl: (mode = 'login', userId?: string) =>
    request<{ auth_url: string }>(
      `/auth/google/login?mode=${encodeURIComponent(mode)}${
        userId ? `&user_id=${encodeURIComponent(userId)}` : ''
      }`
    ),
  getMe: () => request<AuthSession>('/auth/me'),
  disconnectGmail: () =>
    request<GmailStatus>('/auth/google/disconnect', { method: 'POST' }),
  logout: () => request<{ status: string }>('/auth/logout', { method: 'POST' }),

  // Emails
  listEmails: (params?: {
    q?: string;
    category?: string;
    unread_only?: boolean;
    needs_reply?: boolean;
    include_archived?: boolean;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.unread_only) sp.set('unread_only', 'true');
    if (params?.needs_reply) sp.set('needs_reply', 'true');
    if (params?.include_archived) sp.set('include_archived', 'true');
    const qs = sp.toString();
    return request<EmailItem[]>(`/emails${qs ? `?${qs}` : ''}`);
  },
  getEmailDetail: (id: string) =>
    request<{ email: EmailItem; thread: EmailItem[] }>(`/emails/${id}`),
  syncEmails: (forceFull = false) =>
    request<{ mode: string; new_count: number; updated_count: number; message: string }>(
      `/emails/sync?force_full=${forceFull}`,
      { method: 'POST' }
    ),
  markRead: (id: string, isUnread: boolean) =>
    request<EmailItem>(`/emails/${id}/read?is_unread=${isUnread}`, { method: 'PATCH' }),
  analyzeEmail: (id: string) =>
    request<{ email: EmailItem }>(`/emails/${id}/analyze`, { method: 'POST' }),
  summarizeEmail: (id: string, style: 'short' | 'detailed' | 'action') =>
    request<{
      summary: string;
      important_points: string[];
      dates_and_deadlines: string[];
      required_actions: string[];
      suggested_next_steps: string[];
    }>(`/emails/${id}/summarize?style=${style}`, { method: 'POST' }),
  generateReply: (id: string, tone: string, instructions?: string) =>
    request<{ subject: string; body: string; tone: string; notes: string; to_email: string }>(
      `/emails/${id}/reply/generate`,
      {
        method: 'POST',
        body: JSON.stringify({ tone, instructions }),
      }
    ),
  saveDraft: (id: string, payload: { to_email: string; subject: string; body: string }) =>
    request<{ draft_id: string; mode: string }>(`/emails/${id}/reply/draft`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, confirmed: true }),
    }),
  sendReply: (
    id: string,
    payload: { to_email: string; subject: string; body: string; confirmed: boolean }
  ) =>
    request<{ sent: boolean; mode: string; message_id: string; note?: string }>(
      `/emails/${id}/reply/send`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  applyLabel: (id: string, label: string, confirmed: boolean) =>
    request<EmailItem>(`/emails/${id}/label`, {
      method: 'POST',
      body: JSON.stringify({ label, confirmed }),
    }),
  archiveEmail: (id: string, confirmed: boolean) =>
    request<EmailItem>(`/emails/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ confirmed }),
    }),

  // Tasks
  listTasks: (status?: string, priority?: string) => {
    const sp = new URLSearchParams();
    if (status && status !== 'All') sp.set('status', status);
    if (priority && priority !== 'All') sp.set('priority', priority);
    const qs = sp.toString();
    return request<TaskItem[]>(`/tasks${qs ? `?${qs}` : ''}`);
  },
  createTask: (payload: {
    title: string;
    description?: string;
    deadline?: string | null;
    priority: string;
  }) =>
    request<TaskItem>('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id: string, payload: Partial<TaskItem>) =>
    request<TaskItem>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTask: (id: string) => request<{ deleted: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),

  // Agent
  listConversations: () => request<AgentConversation[]>('/agent/conversations'),
  getConversationMessages: (id: string) =>
    request<AgentMessage[]>(`/agent/conversations/${id}/messages`),
  chatWithAgent: (message: string, conversationId?: string | null) =>
    request<{ conversation_id: string; message: AgentMessage }>('/agent/chat', {
      method: 'POST',
      body: JSON.stringify({ message, conversation_id: conversationId }),
    }),
  approveAgentAction: (payload: {
    message_id: string;
    action_id: string;
    approved: boolean;
    edited_payload?: Record<string, any>;
  }) =>
    request<{ executed: boolean; message: AgentMessage }>('/agent/approve', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Dashboard & Analytics
  getBriefing: () => request<DailyBriefing>('/dashboard/briefing'),
  getAnalytics: () => request<AnalyticsData>('/dashboard/analytics'),
  getNotifications: () => request<NotificationItem[]>('/dashboard/notifications'),

  // Settings
  getSettings: () => request<UserPreferences>('/settings'),
  updateSettings: (payload: Partial<UserPreferences>) =>
    request<UserPreferences>('/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  testAI: () => request<{ provider: string; connected: boolean; message: string }>('/settings/test-ai', { method: 'POST' }),
  testDB: () => request<{ connected: boolean; database_type?: string; message: string }>('/settings/test-db', { method: 'POST' }),
  deleteAccount: () => request<{ deleted: boolean }>('/settings/account', { method: 'DELETE' }),
};
