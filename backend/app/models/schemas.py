from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

EmailCategory = Literal[
    "Important",
    "Work",
    "Education",
    "Personal",
    "Promotions",
    "Social",
    "Updates",
    "Other",
]

UrgencyLevel = Literal["High", "Medium", "Low"]
ReplyTone = Literal["Professional", "Friendly", "Formal", "Short and concise"]
SummaryStyle = Literal["short", "detailed", "action"]
TaskPriority = Literal["High", "Medium", "Low"]
TaskStatus = Literal["Pending", "Completed"]


# --- Auth & User ---
class ProfileOut(BaseModel):
    id: str
    email: str
    full_name: str
    avatar_url: str = ""
    timezone: str = "UTC"
    is_demo_user: bool = False


class GmailStatusOut(BaseModel):
    connected: bool
    email: Optional[str] = None
    scopes: list[str] = Field(default_factory=list)
    last_synced_at: Optional[datetime] = None
    oauth_configured: bool = False
    mode: Literal["live", "demo", "disconnected"] = "disconnected"


class AuthSessionOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: ProfileOut
    gmail_status: GmailStatusOut


class SystemConfigStatusOut(BaseModel):
    google_oauth_configured: bool
    ai_provider: str
    ai_configured: bool
    supabase_configured: bool
    demo_mode_enabled: bool
    redirect_uri: str


# --- AI Structured Outputs ---
class ClassificationOutput(BaseModel):
    category: EmailCategory = "Other"
    priority: int = Field(default=5, ge=1, le=10)
    urgency: UrgencyLevel = "Medium"
    reply_required: bool = False
    action_required: bool = False
    reason: str = ""


class SummaryOutput(BaseModel):
    summary_short: str = ""
    summary_detailed: str = ""
    summary_action: str = ""
    important_points: list[str] = Field(default_factory=list)
    dates_and_deadlines: list[str] = Field(default_factory=list)
    required_actions: list[str] = Field(default_factory=list)
    suggested_next_steps: list[str] = Field(default_factory=list)


class ExtractedTaskItem(BaseModel):
    task: str
    description: str = ""
    deadline: Optional[str] = None  # ISO datetime string or None if ambiguous
    deadline_uncertain: bool = False
    priority: TaskPriority = "Medium"
    status: TaskStatus = "Pending"


class TaskExtractionOutput(BaseModel):
    tasks: list[ExtractedTaskItem] = Field(default_factory=list)


class ReplyGenerationOutput(BaseModel):
    subject: str = ""
    body: str = ""
    tone: str = "Professional"
    notes: str = ""


# --- Email API Schemas ---
class EmailAnalysisOut(BaseModel):
    category: str
    priority_score: int
    urgency_level: str
    reason: str
    reply_required: bool
    action_required: bool
    summary_short: str
    summary_detailed: str
    summary_action: str
    key_points: list[str] = Field(default_factory=list)
    dates_deadlines: list[str] = Field(default_factory=list)
    next_steps: list[str] = Field(default_factory=list)
    analyzed_at: datetime


class EmailOut(BaseModel):
    id: str
    gmail_id: str
    thread_id: str
    sender_name: str
    sender_email: str
    recipient_email: str
    subject: str
    snippet: str
    body_text: str
    body_html_sanitized: str
    received_at: datetime
    is_unread: bool
    is_starred: bool
    is_archived: bool
    labels: list[str] = Field(default_factory=list)
    is_demo: bool = False
    analysis: Optional[EmailAnalysisOut] = None


class GenerateReplyRequest(BaseModel):
    tone: ReplyTone = "Professional"
    instructions: Optional[str] = None


class DraftOrSendRequest(BaseModel):
    to_email: str
    subject: str
    body: str
    confirmed: bool = False


class LabelRequest(BaseModel):
    label: str
    confirmed: bool = False


class ArchiveRequest(BaseModel):
    confirmed: bool = False


# --- Task API Schemas ---
class TaskOut(BaseModel):
    id: str
    email_id: Optional[str] = None
    title: str
    description: str
    source_subject: str
    source_sender: str
    deadline: Optional[datetime] = None
    deadline_uncertain: bool = False
    priority: str
    status: str
    is_demo: bool = False
    created_at: datetime
    updated_at: datetime


class TaskCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = ""
    deadline: Optional[datetime] = None
    deadline_uncertain: bool = False
    priority: TaskPriority = "Medium"
    email_id: Optional[str] = None


class TaskUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    description: Optional[str] = None
    deadline: Optional[datetime] = None
    deadline_uncertain: Optional[bool] = None
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None


# --- Agent Chat ---
class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: Optional[str] = None


class PendingActionOut(BaseModel):
    action_id: str
    action_type: Literal["send_email", "archive_email", "apply_label", "create_draft"]
    title: str
    description: str
    payload: dict[str, Any]


class AgentMessageOut(BaseModel):
    id: str
    role: str
    content: str
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    pending_action: Optional[PendingActionOut] = None
    created_at: datetime


class AgentConversationOut(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ApproveActionRequest(BaseModel):
    message_id: str
    action_id: str
    approved: bool
    edited_payload: Optional[dict[str, Any]] = None


# --- Dashboard, Briefing & Analytics ---
class DailyBriefingOut(BaseModel):
    total_emails: int
    unread_emails: int
    important_emails: int
    pending_replies: int
    upcoming_deadlines: int
    tasks_extracted: int
    briefing_text: str
    top_attention_emails: list[EmailOut] = Field(default_factory=list)
    mode: Literal["live", "demo"] = "demo"


class AnalyticsOut(BaseModel):
    emails_over_time: list[dict[str, Any]]
    category_distribution: list[dict[str, Any]]
    important_vs_normal: list[dict[str, Any]]
    unread_vs_read: list[dict[str, Any]]
    tasks_completed_vs_pending: list[dict[str, Any]]
    activity_trends: list[dict[str, Any]]


# --- Preferences / Settings ---
class PreferencesOut(BaseModel):
    ai_provider: str
    ai_model: str
    default_reply_tone: str
    sync_interval_minutes: int
    auto_sync_enabled: bool
    notify_high_priority: bool
    notify_deadlines: bool
    confirm_before_archive: bool
    confirm_before_label: bool
    confirm_before_send: bool = True


class PreferencesUpdateRequest(BaseModel):
    ai_provider: Optional[Literal["gemini", "openai"]] = None
    ai_model: Optional[str] = None
    default_reply_tone: Optional[ReplyTone] = None
    sync_interval_minutes: Optional[int] = Field(default=None, ge=1, le=60)
    auto_sync_enabled: Optional[bool] = None
    notify_high_priority: Optional[bool] = None
    notify_deadlines: Optional[bool] = None
    confirm_before_archive: Optional[bool] = None
    confirm_before_label: Optional[bool] = None
    # Sending emails ALWAYS requires confirmation; ignored if False
    confirm_before_send: Optional[bool] = True


class NotificationOut(BaseModel):
    id: str
    title: str
    message: str
    level: Literal["high", "medium", "info"]
    email_id: Optional[str] = None
    created_at: datetime
