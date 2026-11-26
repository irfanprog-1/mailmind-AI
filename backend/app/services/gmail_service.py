import base64
import logging
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import parseaddr, parsedate_to_datetime
from typing import Any, Optional
from urllib.parse import urlencode

import httpx
from google.auth.transport.requests import Request as GoogleAuthRequest
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    decrypt_secret,
    encrypt_secret,
    html_to_clean_text,
    sanitize_html_email,
)
from app.models.db_models import ActionLog, ConnectedAccount, Email, Profile

logger = logging.getLogger("mailmind.gmail")

# Minimum required scopes with explicit explanation:
# - openid, userinfo.email, userinfo.profile: Identify user & Google Sign-In
# - gmail.readonly: Fetch inbox messages, threads, unread count, and search
# - gmail.send: Send emails ONLY after explicit user confirmation
# - gmail.modify: Create drafts, apply labels, and archive messages after user approval
GMAIL_SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/gmail.modify",
]


def build_google_auth_url(state: str) -> str:
    settings = get_settings()
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": " ".join(GMAIL_SCOPES),
        "access_type": "offline",
        "include_granted_scopes": "true",
        "prompt": "consent",
        "state": state,
    }
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"


async def exchange_code_for_tokens(code: str) -> dict[str, Any]:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
        )
        if resp.status_code != 200:
            logger.error("Google token exchange failed with status %s", resp.status_code)
            raise ValueError(f"Google OAuth token exchange failed ({resp.status_code}).")
        return resp.json()


async def fetch_google_userinfo(access_token: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if resp.status_code != 200:
            raise ValueError("Failed to fetch Google user profile.")
        return resp.json()


def save_connected_account(
    db: Session,
    user: Profile,
    token_data: dict[str, Any],
    userinfo: dict[str, Any],
) -> ConnectedAccount:
    access_token = token_data["access_token"]
    refresh_token = token_data.get("refresh_token")
    expires_in = int(token_data.get("expires_in", 3600))
    token_expiry = datetime.now(timezone.utc) + timedelta(seconds=expires_in)
    scopes = token_data.get("scope", " ".join(GMAIL_SCOPES))

    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.provider == "google")
        .first()
    )
    if account:
        account.email = userinfo.get("email", user.email)
        account.google_user_id = userinfo.get("id")
        account.encrypted_access_token = encrypt_secret(access_token) or ""
        if refresh_token:
            account.encrypted_refresh_token = encrypt_secret(refresh_token)
        account.token_expiry = token_expiry
        account.scopes = scopes
        account.is_active = True
    else:
        account = ConnectedAccount(
            user_id=user.id,
            provider="google",
            google_user_id=userinfo.get("id"),
            email=userinfo.get("email", user.email),
            encrypted_access_token=encrypt_secret(access_token) or "",
            encrypted_refresh_token=encrypt_secret(refresh_token),
            token_expiry=token_expiry,
            scopes=scopes,
            is_active=True,
        )
        db.add(account)

    db.commit()
    db.refresh(account)
    return account


def get_valid_credentials(db: Session, account: ConnectedAccount) -> Credentials:
    settings = get_settings()
    access_token = decrypt_secret(account.encrypted_access_token)
    refresh_token = decrypt_secret(account.encrypted_refresh_token)

    if not access_token:
        account.is_active = False
        db.commit()
        raise ValueError("Stored Gmail access token is unreadable. Please reconnect Gmail.")

    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GOOGLE_CLIENT_ID,
        client_secret=settings.GOOGLE_CLIENT_SECRET,
        scopes=account.scopes.split() if account.scopes else GMAIL_SCOPES,
    )

    expiry = account.token_expiry
    needs_refresh = False
    if expiry:
        exp_utc = expiry if expiry.tzinfo else expiry.replace(tzinfo=timezone.utc)
        if exp_utc <= datetime.now(timezone.utc) + timedelta(minutes=2):
            needs_refresh = True

    if needs_refresh:
        if not refresh_token:
            account.is_active = False
            db.commit()
            raise ValueError("Gmail access token expired and no refresh token is available.")
        try:
            creds.refresh(GoogleAuthRequest())
            account.encrypted_access_token = encrypt_secret(creds.token) or ""
            if creds.expiry:
                account.token_expiry = (
                    creds.expiry
                    if creds.expiry.tzinfo
                    else creds.expiry.replace(tzinfo=timezone.utc)
                )
            db.commit()
        except Exception as exc:
            logger.warning("Gmail token refresh failed for user %s: %s", account.user_id, type(exc).__name__)
            account.is_active = False
            db.commit()
            raise ValueError("Gmail authorization expired or was revoked. Please reconnect Gmail.")

    return creds


def build_gmail_client(db: Session, account: ConnectedAccount):
    creds = get_valid_credentials(db, account)
    return build("gmail", "v1", credentials=creds, cache_discovery=False)


def _decode_b64_urlsafe(data: Optional[str]) -> str:
    if not data:
        return ""
    padded = data + "=" * (-len(data) % 4)
    try:
        return base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8", errors="replace")
    except Exception:
        return ""


def _extract_payload_bodies(payload: dict[str, Any]) -> tuple[str, str]:
    plain_parts: list[str] = []
    html_parts: list[str] = []

    def walk(part: dict[str, Any]) -> None:
        mime = part.get("mimeType", "")
        body = part.get("body", {})
        data = body.get("data")
        if data:
            decoded = _decode_b64_urlsafe(data)
            if mime == "text/plain":
                plain_parts.append(decoded)
            elif mime == "text/html":
                html_parts.append(decoded)
        for child in part.get("parts", []) or []:
            walk(child)

    walk(payload)
    plain_raw = "\n".join(plain_parts).strip()
    html_raw = "\n".join(html_parts).strip()
    html_safe = sanitize_html_email(html_raw) if html_raw else ""

    # Clean HTML/CSS/entities out of plain text so raw HTML code never appears
    if plain_raw and ("<" in plain_raw or "&lt;" in plain_raw or "&#" in plain_raw or "&nbsp;" in plain_raw):
        plain = html_to_clean_text(plain_raw)
    else:
        plain = plain_raw

    if not plain and html_raw:
        plain = html_to_clean_text(html_raw)
    return plain, html_safe


def _parse_gmail_message(msg: dict[str, Any]) -> dict[str, Any]:
    payload = msg.get("payload", {})
    headers = {h["name"].lower(): h["value"] for h in payload.get("headers", []) if "name" in h}
    sender_name, sender_email = parseaddr(headers.get("from", ""))
    _, recipient_email = parseaddr(headers.get("to", ""))
    subject = headers.get("subject", "(No Subject)")
    date_str = headers.get("date", "")
    received_at = datetime.now(timezone.utc)
    if date_str:
        try:
            dt = parsedate_to_datetime(date_str)
            received_at = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except Exception:
            pass
    elif msg.get("internalDate"):
        try:
            received_at = datetime.fromtimestamp(
                int(msg["internalDate"]) / 1000.0, tz=timezone.utc
            )
        except Exception:
            pass

    body_text, body_html_sanitized = _extract_payload_bodies(payload)
    labels = msg.get("labelIds", []) or []
    clean_snippet = html_to_clean_text(msg.get("snippet", ""))

    return {
        "gmail_id": msg["id"],
        "thread_id": msg.get("threadId", msg["id"]),
        "sender_name": sender_name or sender_email,
        "sender_email": sender_email or "unknown@gmail.com",
        "recipient_email": recipient_email,
        "subject": subject,
        "snippet": clean_snippet,
        "body_text": body_text or clean_snippet,
        "body_html_sanitized": body_html_sanitized,
        "received_at": received_at,
        "is_unread": "UNREAD" in labels,
        "is_starred": "STARRED" in labels,
        "is_archived": "INBOX" not in labels,
        "labels": labels,
    }


def upsert_gmail_message(db: Session, user_id: str, parsed: dict[str, Any]) -> tuple[Email, bool]:
    existing = (
        db.query(Email)
        .filter(Email.user_id == user_id, Email.gmail_id == parsed["gmail_id"])
        .first()
    )
    if existing:
        existing.is_unread = parsed["is_unread"]
        existing.is_starred = parsed["is_starred"]
        existing.is_archived = parsed["is_archived"]
        existing.labels = parsed["labels"]
        existing.snippet = parsed["snippet"]
        db.commit()
        return existing, False

    email_obj = Email(
        user_id=user_id,
        gmail_id=parsed["gmail_id"],
        thread_id=parsed["thread_id"],
        sender_name=parsed["sender_name"],
        sender_email=parsed["sender_email"],
        recipient_email=parsed["recipient_email"],
        subject=parsed["subject"],
        snippet=parsed["snippet"],
        body_text=parsed["body_text"],
        body_html_sanitized=parsed["body_html_sanitized"],
        received_at=parsed["received_at"],
        is_unread=parsed["is_unread"],
        is_starred=parsed["is_starred"],
        is_archived=parsed["is_archived"],
        labels=parsed["labels"],
        is_demo=False,
    )
    db.add(email_obj)
    db.commit()
    db.refresh(email_obj)
    return email_obj, True


def sync_gmail_for_user(
    db: Session,
    user: Profile,
    account: ConnectedAccount,
    max_results: int = 25,
    force_full: bool = False,
) -> dict[str, Any]:
    """
    Incremental Gmail synchronization using historyId.
    Falls back to full sync when historyId is missing or expired (HTTP 404).
    """
    service = build_gmail_client(db, account)
    new_emails: list[Email] = []
    updated_count = 0
    used_incremental = False

    message_ids: list[str] = []
    latest_history_id: Optional[str] = None

    if account.history_id and not force_full:
        try:
            history_resp = (
                service.users()
                .history()
                .list(
                    userId="me",
                    startHistoryId=account.history_id,
                    historyTypes=["messageAdded", "labelAdded", "labelRemoved"],
                )
                .execute()
            )
            used_incremental = True
            latest_history_id = history_resp.get("historyId", account.history_id)
            seen = set()
            for item in history_resp.get("history", []) or []:
                for m_added in item.get("messagesAdded", []) or []:
                    mid = m_added.get("message", {}).get("id")
                    if mid and mid not in seen:
                        seen.add(mid)
                        message_ids.append(mid)
                for lbl in (item.get("labelsAdded", []) or []) + (item.get("labelsRemoved", []) or []):
                    mid = lbl.get("message", {}).get("id")
                    if mid and mid not in seen:
                        seen.add(mid)
                        message_ids.append(mid)
        except HttpError as err:
            if err.resp.status == 404:
                logger.info("Gmail historyId expired for user %s; falling back to full sync.", user.id)
                used_incremental = False
            else:
                raise

    if not used_incremental:
        profile_info = service.users().getProfile(userId="me").execute()
        latest_history_id = profile_info.get("historyId")
        list_resp = (
            service.users()
            .messages()
            .list(userId="me", maxResults=max_results, labelIds=["INBOX"])
            .execute()
        )
        message_ids = [m["id"] for m in list_resp.get("messages", []) or []]

    for mid in message_ids[:max_results]:
        try:
            full_msg = (
                service.users().messages().get(userId="me", id=mid, format="full").execute()
            )
            parsed = _parse_gmail_message(full_msg)
            email_obj, is_new = upsert_gmail_message(db, user.id, parsed)
            if is_new:
                new_emails.append(email_obj)
            else:
                updated_count += 1
        except HttpError as err:
            if err.resp.status == 404:
                continue
            logger.warning("Failed fetching message %s: %s", mid, err.resp.status)

    if latest_history_id:
        account.history_id = str(latest_history_id)
    account.last_synced_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "mode": "incremental" if used_incremental else "full",
        "new_count": len(new_emails),
        "updated_count": updated_count,
        "new_emails": new_emails,
    }


def create_gmail_draft(
    db: Session,
    user: Profile,
    to_email: str,
    subject: str,
    body: str,
    thread_id: Optional[str] = None,
) -> dict[str, Any]:
    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.is_active == True)  # noqa: E712
        .first()
    )
    msg = EmailMessage()
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")

    if not account:
        log = ActionLog(
            user_id=user.id,
            action_type="create_draft",
            status="completed_demo",
            details={"to": to_email, "subject": subject},
        )
        db.add(log)
        db.commit()
        return {"draft_id": f"demo-draft-{log.id[:8]}", "mode": "demo", "to": to_email, "subject": subject}

    service = build_gmail_client(db, account)
    draft_body: dict[str, Any] = {"message": {"raw": raw}}
    if thread_id and not thread_id.startswith("demo-"):
        draft_body["message"]["threadId"] = thread_id

    draft = service.users().drafts().create(userId="me", body=draft_body).execute()
    db.add(
        ActionLog(
            user_id=user.id,
            action_type="create_draft",
            status="completed",
            details={"draft_id": draft.get("id"), "to": to_email, "subject": subject},
        )
    )
    db.commit()
    return {"draft_id": draft.get("id"), "mode": "live", "to": to_email, "subject": subject}


def send_gmail_email(
    db: Session,
    user: Profile,
    to_email: str,
    subject: str,
    body: str,
    confirmed: bool,
    thread_id: Optional[str] = None,
    email_id: Optional[str] = None,
) -> dict[str, Any]:
    if not confirmed:
        raise PermissionError("Explicit user confirmation is required before sending any email.")

    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.is_active == True)  # noqa: E712
        .first()
    )
    if not account:
        log = ActionLog(
            user_id=user.id,
            email_id=email_id,
            action_type="send_email",
            status="completed_demo",
            details={"to": to_email, "subject": subject},
        )
        db.add(log)
        db.commit()
        return {
            "sent": True,
            "mode": "demo",
            "message_id": f"demo-sent-{log.id[:8]}",
            "note": "Simulated send in Demo Mode (connect Gmail to send live emails).",
        }

    service = build_gmail_client(db, account)
    msg = EmailMessage()
    msg["To"] = to_email
    msg["From"] = account.email
    msg["Subject"] = subject
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")

    payload: dict[str, Any] = {"raw": raw}
    if thread_id and not thread_id.startswith("demo-"):
        payload["threadId"] = thread_id

    sent = service.users().messages().send(userId="me", body=payload).execute()
    db.add(
        ActionLog(
            user_id=user.id,
            email_id=email_id,
            action_type="send_email",
            status="completed",
            details={"gmail_message_id": sent.get("id"), "to": to_email, "subject": subject},
        )
    )
    db.commit()
    return {"sent": True, "mode": "live", "message_id": sent.get("id")}


def apply_label_to_email(
    db: Session,
    user: Profile,
    email: Email,
    label_name: str,
    confirmed: bool,
) -> Email:
    if email.user_id != user.id:
        raise PermissionError("Access denied.")
    if not confirmed:
        raise PermissionError("User confirmation required before applying label.")

    clean_label = label_name.strip()[:48]
    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.is_active == True)  # noqa: E712
        .first()
    )

    if account and not email.is_demo:
        service = build_gmail_client(db, account)
        existing_labels = service.users().labels().list(userId="me").execute().get("labels", [])
        label_id = None
        for lbl in existing_labels:
            if lbl.get("name", "").lower() == clean_label.lower():
                label_id = lbl["id"]
                break
        if not label_id:
            created = (
                service.users()
                .labels()
                .create(
                    userId="me",
                    body={
                        "name": clean_label,
                        "labelListVisibility": "labelShow",
                        "messageListVisibility": "show",
                    },
                )
                .execute()
            )
            label_id = created["id"]
        service.users().messages().modify(
            userId="me", id=email.gmail_id, body={"addLabelIds": [label_id]}
        ).execute()

    current = list(email.labels or [])
    if clean_label not in current:
        current.append(clean_label)
    email.labels = current
    db.add(
        ActionLog(
            user_id=user.id,
            email_id=email.id,
            action_type="apply_label",
            status="completed",
            details={"label": clean_label},
        )
    )
    db.commit()
    db.refresh(email)
    return email


def archive_email_message(
    db: Session,
    user: Profile,
    email: Email,
    confirmed: bool,
) -> Email:
    if email.user_id != user.id:
        raise PermissionError("Access denied.")
    if not confirmed:
        raise PermissionError("Explicit user confirmation is required before archiving.")

    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.is_active == True)  # noqa: E712
        .first()
    )
    if account and not email.is_demo:
        service = build_gmail_client(db, account)
        service.users().messages().modify(
            userId="me", id=email.gmail_id, body={"removeLabelIds": ["INBOX"]}
        ).execute()

    email.is_archived = True
    email.labels = [lbl for lbl in (email.labels or []) if lbl != "INBOX"]
    db.add(
        ActionLog(
            user_id=user.id,
            email_id=email.id,
            action_type="archive_email",
            status="completed",
            details={"subject": email.subject},
        )
    )
    db.commit()
    db.refresh(email)
    return email
