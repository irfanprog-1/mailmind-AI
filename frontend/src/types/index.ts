export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string;
  timezone: string;
  is_demo_user: boolean;
}

export interface GmailStatus {
  connected: boolean;
  email: string | null;
  scopes: string[];
  last_synced_at: string | null;
  oauth_configured: boolean;
  mode: 'live' | 'demo' | 'disconnected';
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  user: UserProfile;
  gmail_status: GmailStatus;
}

export interface SystemConfigStatus {
  google_oauth_configured: boolean;
  ai_provider: string;
  ai_configured: boolean;
  supabase_configured: boolean;
  demo_mode_enabled: boolean;
  redirect_uri: string;
}

export interface EmailAnalysis {
  category: string;
  priority_score: number;
  urgency_level: 'High' | 'Medium' | 'Low' | string;
  reason: string;
  reply_required: boolean;
  action_required: boolean;
  summary_short: string;
  summary_detailed: string;
  summary_action: string;
  key_points: string[];
  dates_deadlines: string[];
  next_steps: string[];
  analyzed_at: string;
}

export interface EmailItem {
  id: string;
  gmail_id: string;
  thread_id: string;
  sender_name: string;
  sender_email: string;
  recipient_email: string;
  subject: string;
  snippet: string;
  body_text: string;
  body_html_sanitized: string;
  received_at: string;
  is_unread: boolean;
  is_starred: boolean;
  is_archived: boolean;
  labels: string[];
  is_demo: boolean;
  analysis: EmailAnalysis | null;
}

export interface TaskItem {
  id: string;
  email_id: string | null;
  title: string;
  description: string;
  source_subject: string;
  source_sender: string;
  deadline: string | null;
  deadline_uncertain: boolean;
  priority: 'High' | 'Medium' | 'Low' | string;
  status: 'Pending' | 'Completed' | string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface PendingAction {
  action_id: string;
  action_type: 'send_email' | 'archive_email' | 'apply_label' | 'create_draft';
  title: string;
  description: string;
  payload: Record<string, any>;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tool_calls: Array<{ tool: string; args?: Record<string, any>; count?: number }>;
  pending_action: PendingAction | null;
  created_at: string;
}

export interface AgentConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface DailyBriefing {
  total_emails: number;
  unread_emails: number;
  important_emails: number;
  pending_replies: number;
  upcoming_deadlines: number;
  tasks_extracted: number;
  briefing_text: string;
  top_attention_emails: EmailItem[];
  mode: 'live' | 'demo';
}

export interface AnalyticsData {
  emails_over_time: Array<{ date: string; total: number; important: number }>;
  category_distribution: Array<{ name: string; value: number }>;
  important_vs_normal: Array<{ name: string; value: number }>;
  unread_vs_read: Array<{ name: string; value: number }>;
  tasks_completed_vs_pending: Array<{ name: string; value: number }>;
  activity_trends: Array<{ urgency: string; count: number }>;
}

export interface UserPreferences {
  ai_provider: 'gemini' | 'openai';
  ai_model: string;
  default_reply_tone: 'Professional' | 'Friendly' | 'Formal' | 'Short and concise';
  sync_interval_minutes: number;
  auto_sync_enabled: boolean;
  notify_high_priority: boolean;
  notify_deadlines: boolean;
  confirm_before_archive: boolean;
  confirm_before_label: boolean;
  confirm_before_send: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  level: 'high' | 'medium' | 'info';
  email_id: string | null;
  created_at: string;
}
