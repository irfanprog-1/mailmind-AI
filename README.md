# MailMind AI — Hybrid AI Email Management Agent

MailMind AI is a full-stack SaaS web application featuring a **Hybrid AI Email Management Agent** (Automatic background triage + Conversational LangGraph copilot) with real Google OAuth 2.0 / Gmail API integration, structured AI classification & summarization, intelligent deadline extraction, smart reply generation, and strict human-in-the-loop approval gates.

## Tech Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, Recharts, Framer Motion
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy, LangGraph, APScheduler, SlowAPI, Bleach
- **AI Providers (Modular):** Google Gemini (`google-genai`) or OpenAI (`openai`) with structured JSON outputs + deterministic fallback for offline/demo evaluation
- **Database:** Supabase / PostgreSQL (with SQLite seamless local fallback for development & testing)
- **Email Integration:** Gmail API + Google OAuth 2.0 (Authorization Code Flow + CSRF state + Fernet-encrypted backend tokens)

## Folder Structure

```text
mailmind-ai/
├── backend/
│   ├── app/
│   │   ├── agent/          # Hybrid agent (Automatic pipeline + LangGraph conversational tools)
│   │   ├── api/            # FastAPI routers (auth, emails, tasks, agent, dashboard, settings)
│   │   ├── core/           # Config, DB session, JWT, Fernet encryption, HTML & prompt sanitization
│   │   ├── models/         # SQLAlchemy ORM models & Pydantic schemas
│   │   ├── services/       # Modular AI service, Gmail API sync/actions, background worker, demo seed
│   │   └── main.py         # FastAPI entry point
│   ├── migrations/         # Supabase PostgreSQL schema + RLS policies
│   ├── tests/              # Pytest suite
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/     # Collapsible sidebar Layout, Badges
│   │   ├── context/        # AuthContext
│   │   ├── pages/          # Landing, Dashboard, Smart Inbox, AI Assistant, Tasks, Analytics, Settings
│   │   ├── services/       # Typed API client
│   │   └── types/          # TypeScript interfaces
│   └── package.json
├── docs/                   # Step-by-step Google OAuth, Supabase, AI Provider & API guides
├── .env.example
└── README.md
```

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` to `mailmind-ai/backend/.env` and `mailmind-ai/frontend/.env` (or `mailmind-ai/.env`):

```bash
cp .env.example backend/.env
```

Generate secure keys for `SECRET_KEY` and `ENCRYPTION_KEY`:

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

### 2. Start the Backend

```bash
cd mailmind-ai/backend
.venv/Scripts/activate   # On Windows
uvicorn app.main:app --reload --port 8000
```

### 3. Start the Frontend

```bash
cd mailmind-ai/frontend
npm run dev
```

Open `http://localhost:5173`. You can click **Launch Interactive Demo** immediately without external keys, or connect your real Google Gmail, Gemini/OpenAI, and Supabase credentials using the guides in `docs/`:

- [Google OAuth & Gmail Setup](docs/GOOGLE_OAUTH_SETUP.md)
- [Supabase & PostgreSQL Setup](docs/SUPABASE_SETUP.md)
- [AI Provider Setup (Gemini / OpenAI)](docs/AI_PROVIDER_SETUP.md)
- [API Reference](docs/API_REFERENCE.md)

## Product Explainer Video

A 1080p 60fps SaaS explainer animation is included at `video/MailMind_AI_Explainer.mp4`, rendered deterministically from `video/stage.html` via `video/render_video.py`.

```bash
cd mailmind-ai
backend/.venv/Scripts/python.exe video/render_video.py
```

## Running Automated Tests

```bash
# Backend
cd mailmind-ai/backend
.venv/Scripts/python.exe -m pytest -v

# Frontend
cd mailmind-ai/frontend
npm test
```
