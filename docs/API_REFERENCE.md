# MailMind AI — REST API Reference

Base URL: `http://localhost:8000/api`

## Authentication & OAuth
- `GET /auth/config-status` — Reports whether Google OAuth, AI provider, and Supabase are configured.
- `POST /auth/demo-login` — Creates/loads isolated demo user session and seeds demo emails/tasks.
- `GET /auth/google/login` — Generates signed CSRF state and Google OAuth 2.0 consent URL.
- `GET /auth/google/callback` — Verifies state, exchanges authorization code, stores encrypted tokens, issues JWT.
- `GET /auth/me` — Returns current user profile and Gmail connection status.
- `POST /auth/google/disconnect` — Removes stored Gmail OAuth tokens.

## Emails & AI Analysis
- `GET /emails` — Filter inbox by `q`, `category`, `unread_only`, `needs_reply`, `include_archived`.
- `POST /emails/sync` — Incremental Gmail sync using `historyId` (falls back to full sync on 404) + automatic AI pipeline.
- `GET /emails/{id}` — Full email detail + chronological thread messages + AI analysis.
- `POST /emails/{id}/analyze` — Runs classification, summarization, and task extraction.
- `POST /emails/{id}/summarize?style=short|detailed|action` — Generates chosen summary style.
- `POST /emails/{id}/reply/generate` — Generates reply in chosen tone (`Professional`, `Friendly`, `Formal`, `Short and concise`).
- `POST /emails/{id}/reply/draft` — Saves draft to Gmail (or demo log).
- `POST /emails/{id}/reply/send` — Sends reply **only when `confirmed=true`**.
- `POST /emails/{id}/label` — Applies label (with confirmation check).
- `POST /emails/{id}/archive` — Archives email **only when `confirmed=true`**.

## Tasks & Deadlines
- `GET /tasks` — Lists extracted and user-created tasks.
- `POST /tasks` — Creates a task.
- `PATCH /tasks/{id}` — Updates task status, priority, title, or deadline.
- `DELETE /tasks/{id}` — Deletes a task.

## Hybrid Conversational Agent
- `GET /agent/conversations` — Lists chat sessions.
- `POST /agent/chat` — Executes LangGraph multi-step agent workflow and returns response + any `pending_action`.
- `POST /agent/approve` — Executes or rejects a `pending_action` (send, draft, archive, label).

## Dashboard & Settings
- `GET /dashboard/briefing` — Returns Daily Briefing metrics, AI briefing narrative, and top 3 attention emails.
- `GET /dashboard/analytics` — Returns real chart datasets for Recharts.
- `GET /dashboard/notifications` — Returns high-priority email & upcoming deadline alerts.
- `GET /settings`, `PATCH /settings` — Reads/updates user preferences (`confirm_before_send` always enforced true).
- `POST /settings/test-ai`, `POST /settings/test-db` — Live connectivity checks.
- `DELETE /settings/account` — Deletes user profile and all associated data.
