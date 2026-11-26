# AI Provider Setup Guide (Gemini or OpenAI)

MailMind AI uses a modular AI service (`backend/app/services/ai_service.py`) so you only need **one** provider API key (`GEMINI_API_KEY` or `OPENAI_API_KEY`).

## Option A: Google Gemini (Recommended Default)
1. Open [Google AI Studio](https://aistudio.google.com/apikey).
2. Click **Create API Key** and copy your key.
3. Set in `mailmind-ai/backend/.env`:
   ```env
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your-gemini-api-key
   AI_MODEL=gemini-2.5-flash
   ```

## Option B: OpenAI
1. Open [OpenAI Platform API Keys](https://platform.openai.com/api-keys).
2. Click **Create new secret key** and copy it.
3. Set in `mailmind-ai/backend/.env`:
   ```env
   AI_PROVIDER=openai
   OPENAI_API_KEY=sk-your-openai-api-key
   AI_MODEL=gpt-4o-mini
   ```

## Test the Connection
1. Restart the backend.
2. Go to **Settings** in MailMind AI and click **Test AI Connection**.
3. You can also switch between `gemini` and `openai` dynamically in **Settings → AI Provider**.
