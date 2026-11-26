# Supabase & PostgreSQL Setup Guide

MailMind AI supports local SQLite out of the box for instant demos, and Supabase PostgreSQL for production persistence with Row Level Security (RLS).

## 1. Create a Supabase Project
1. Open [Supabase Dashboard](https://supabase.com/dashboard) and sign in.
2. Click **New Project**, choose an organization, enter name `mailmind-ai`, and set a strong database password.

## 2. Run the Schema Migration
1. Open **SQL Editor** in your Supabase project sidebar.
2. Copy the contents of `mailmind-ai/backend/migrations/001_initial_schema.sql`.
3. Paste and click **Run** to create all 9 tables (`profiles`, `connected_accounts`, `emails`, `email_analysis`, `tasks`, `user_preferences`, `agent_conversations`, `agent_messages`, `action_logs`), indexes, and RLS policies.

## 3. Gather Connection Credentials
1. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon public** key (`SUPABASE_ANON_KEY`)
   - **service_role secret** key (`SUPABASE_SERVICE_ROLE_KEY`)
2. Go to **Project Settings → Database → Connection string (URI)** and copy the PostgreSQL URI (`DATABASE_URL`).

## 4. Populate `mailmind-ai/backend/.env`

```env
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
SUPABASE_URL=https://[YOUR-PROJECT-REF].supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## 5. Test the Connection
1. Restart the backend.
2. Open **Settings → Database & Data Privacy** in MailMind AI and click **Test DB Connection**.
3. Confirm it reports `Database connection healthy (postgresql)`.
