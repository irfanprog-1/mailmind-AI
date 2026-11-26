# Google OAuth 2.0 & Gmail API Setup Guide

Follow these steps to connect a real Gmail account to MailMind AI.

## 1. Create a Google Cloud Project
1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project selector at the top and choose **New Project**.
3. Name it `MailMind AI` and click **Create**.

## 2. Enable the Gmail API
1. In the left navigation, go to **APIs & Services → Library**.
2. Search for **Gmail API** and click **Enable**.

## 3. Configure OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** (for personal Gmail testing) and click **Create**.
3. Fill in App Name (`MailMind AI`), User Support Email, and Developer Contact Email.
4. Click **Add or Remove Scopes** and add the minimum required scopes:
   - `openid`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
   - `https://www.googleapis.com/auth/gmail.readonly` (Read inbox, threads, search)
   - `https://www.googleapis.com/auth/gmail.send` (Send replies only after user confirmation)
   - `https://www.googleapis.com/auth/gmail.modify` (Create drafts, apply labels, archive after confirmation)
5. Under **Test Users**, add your Gmail address (required while app is in Testing mode).

## 4. Create OAuth 2.0 Client Credentials
1. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Name: `MailMind AI Web Client`.
4. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
5. Under **Authorized redirect URIs**, add:
   - `http://localhost:8000/api/auth/google/callback`
6. Click **Create** and copy your **Client ID** and **Client Secret**.

## 5. Populate Local `.env`
Add the credentials to `mailmind-ai/backend/.env`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
```

## 6. Test the Connection
1. Restart the FastAPI backend.
2. Open `http://localhost:5173` and click **Connect Gmail with Google**.
3. Sign in and approve the requested scopes.
4. Verify your email appears in the top bar as **Gmail Connected**, then click **Sync & Analyze** on the Dashboard.
