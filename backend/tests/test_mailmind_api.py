import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend app is importable
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'test_mailmind.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["DEMO_MODE_ENABLED"] = "true"
os.environ["GEMINI_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""
os.environ["GOOGLE_CLIENT_ID"] = ""
os.environ["GOOGLE_CLIENT_SECRET"] = ""

from app.core.database import Base, get_db  # noqa: E402
from app.core.security import create_access_token, create_oauth_state, verify_oauth_state  # noqa: E402
from app.main import app  # noqa: E402
from app.models.db_models import ConnectedAccount, Email, Profile  # noqa: E402
from app.services.ai_service import ai_service  # noqa: E402
from app.services.gmail_service import sync_gmail_for_user  # noqa: E402

TEST_ENGINE = create_engine(
    os.environ["DATABASE_URL"], connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_clean_db():
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    yield
    Base.metadata.drop_all(bind=TEST_ENGINE)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_auth_flow(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"

    # Unauthenticated request fails
    r_unauth = client.get("/api/emails")
    assert r_unauth.status_code == 401

    # Demo login succeeds and seeds demo workspace
    r_demo = client.post("/api/auth/demo-login")
    assert r_demo.status_code == 200
    data = r_demo.json()
    assert data["user"]["email"] == "demo@mailmind.ai"
    token = data["access_token"]

    r_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r_me.status_code == 200
    assert r_me.json()["gmail_status"]["mode"] == "demo"


def test_oauth_state_csrf_and_config_check(client):
    state = create_oauth_state(user_id="user-123", mode="connect")
    decoded = verify_oauth_state(state)
    assert decoded["uid"] == "user-123"
    assert decoded["mode"] == "connect"

    with pytest.raises(Exception):
        verify_oauth_state("tampered-state-token")

    # Missing Google credentials returns 503 cleanly
    r = client.get("/api/auth/google/login")
    assert r.status_code in (200, 503)


def test_user_ownership_isolation(client):
    # User 1 demo login
    token1 = client.post("/api/auth/demo-login").json()["access_token"]
    emails1 = client.get("/api/emails", headers={"Authorization": f"Bearer {token1}"}).json()
    assert len(emails1) > 0
    target_email_id = emails1[0]["id"]

    # Create second distinct user directly in DB
    db = TestingSessionLocal()
    u2 = Profile(email="other@example.com", full_name="Other User", is_demo_user=False)
    db.add(u2)
    db.commit()
    db.refresh(u2)
    token2 = create_access_token(u2.id, u2.email, is_demo=False)
    db.close()

    # User 2 cannot access User 1's email
    r_forbidden = client.get(
        f"/api/emails/{target_email_id}",
        headers={"Authorization": f"Bearer {token2}"},
    )
    assert r_forbidden.status_code == 404


def test_ai_classification_summarization_reply_and_tasks(client):
    from datetime import datetime, timezone

    now = datetime(2026, 11, 23, 10, 0, tzinfo=timezone.utc)
    cls = ai_service.classify_email(
        subject="Assignment 3 Deadline Reminder",
        sender="Prof. Smith <smith@university.edu>",
        received_at=now,
        body="Please submit the project report by Friday at 5 PM. Confirm if you have questions?",
    )
    assert cls.category == "Education"
    assert cls.priority >= 7
    assert cls.reply_required is True

    tasks = ai_service.extract_tasks(
        subject="Assignment 3",
        sender="smith@university.edu",
        received_at=now,
        body="Please submit the project report by Friday at 5 PM.",
        user_timezone="UTC",
    )
    assert len(tasks.tasks) >= 1
    assert tasks.tasks[0].deadline is not None
    assert "2026-11-27T17:00" in tasks.tasks[0].deadline

    # Ambiguous deadline flagged
    ambig = ai_service.extract_tasks(
        subject="Review",
        sender="lead@acme.com",
        received_at=now,
        body="Please review the roadmap soon when you get a chance.",
    )
    assert len(ambig.tasks) >= 1
    assert ambig.tasks[0].deadline is None
    assert ambig.tasks[0].deadline_uncertain is True


def test_approval_workflow_for_send_and_archive(client):
    token = client.post("/api/auth/demo-login").json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    emails = client.get("/api/emails", headers=headers).json()
    eid = emails[0]["id"]

    # Summarize in all 3 styles
    for style in ("short", "detailed", "action"):
        rs = client.post(f"/api/emails/{eid}/summarize?style={style}", headers=headers)
        assert rs.status_code == 200
        assert rs.json()["summary"]

    # Generate reply
    rr = client.post(
        f"/api/emails/{eid}/reply/generate",
        headers=headers,
        json={"tone": "Professional"},
    )
    assert rr.status_code == 200
    draft = rr.json()

    # Sending WITHOUT confirmed=True MUST fail
    r_unconfirmed = client.post(
        f"/api/emails/{eid}/reply/send",
        headers=headers,
        json={
            "to_email": draft["to_email"],
            "subject": draft["subject"],
            "body": draft["body"],
            "confirmed": False,
        },
    )
    assert r_unconfirmed.status_code == 400

    # Sending WITH confirmed=True succeeds
    r_confirmed = client.post(
        f"/api/emails/{eid}/reply/send",
        headers=headers,
        json={
            "to_email": draft["to_email"],
            "subject": draft["subject"],
            "body": draft["body"],
            "confirmed": True,
        },
    )
    assert r_confirmed.status_code == 200
    assert r_confirmed.json()["sent"] is True

    # Archiving without confirmed=True MUST fail
    r_arch_fail = client.post(
        f"/api/emails/{eid}/archive",
        headers=headers,
        json={"confirmed": False},
    )
    assert r_arch_fail.status_code == 400


def test_hybrid_conversational_agent_and_approval(client):
    token = client.post("/api/auth/demo-login").json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Unread summary
    r1 = client.post(
        "/api/agent/chat",
        headers=headers,
        json={"message": "Summarize my unread emails."},
    )
    assert r1.status_code == 200
    conv_id = r1.json()["conversation_id"]
    assert "search_emails" in [t["tool"] for t in r1.json()["message"]["tool_calls"]]

    # Draft reply triggers pending_action approval gate
    r2 = client.post(
        "/api/agent/chat",
        headers=headers,
        json={"message": "Draft a reply to the latest project email.", "conversation_id": conv_id},
    )
    assert r2.status_code == 200
    msg = r2.json()["message"]
    assert msg["pending_action"] is not None
    assert msg["pending_action"]["action_type"] == "send_email"

    # Rejecting action leaves inbox untouched
    r_reject = client.post(
        "/api/agent/approve",
        headers=headers,
        json={
            "message_id": msg["id"],
            "action_id": msg["pending_action"]["action_id"],
            "approved": False,
        },
    )
    assert r_reject.status_code == 200
    assert r_reject.json()["executed"] is False


def test_task_crud_and_dashboard_analytics_and_settings(client):
    token = client.post("/api/auth/demo-login").json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Create task
    rt = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Prepare demo slides", "priority": "High"},
    )
    assert rt.status_code == 201
    tid = rt.json()["id"]

    # Update task
    ru = client.patch(f"/api/tasks/{tid}", headers=headers, json={"status": "Completed"})
    assert ru.status_code == 200
    assert ru.json()["status"] == "Completed"

    # Briefing & analytics
    rb = client.get("/api/dashboard/briefing", headers=headers)
    assert rb.status_code == 200
    assert rb.json()["total_emails"] > 0

    ra = client.get("/api/dashboard/analytics", headers=headers)
    assert ra.status_code == 200
    assert len(ra.json()["category_distribution"]) > 0

    # Settings invariant: confirm_before_send stays True
    rs = client.patch(
        "/api/settings",
        headers=headers,
        json={"confirm_before_send": False, "default_reply_tone": "Friendly"},
    )
    assert rs.status_code == 200
    assert rs.json()["confirm_before_send"] is True
    assert rs.json()["default_reply_tone"] == "Friendly"

    # Delete task
    rd = client.delete(f"/api/tasks/{tid}", headers=headers)
    assert rd.status_code == 200


def test_gmail_incremental_sync_with_mocked_service():
    db = TestingSessionLocal()
    user = Profile(email="live@gmail.com", full_name="Live User", is_demo_user=False)
    db.add(user)
    db.commit()
    db.refresh(user)

    account = ConnectedAccount(
        user_id=user.id,
        provider="google",
        email="live@gmail.com",
        encrypted_access_token="encrypted-placeholder",
        history_id="1000",
        is_active=True,
    )
    db.add(account)
    db.commit()
    db.refresh(account)

    mock_service = MagicMock()
    mock_service.users().history().list().execute.return_value = {
        "historyId": "1005",
        "history": [{"messagesAdded": [{"message": {"id": "gm-999"}}]}],
    }
    import base64
    body_b64 = base64.urlsafe_b64encode(b"Please review the attached contract by tomorrow.").decode()
    mock_service.users().messages().get().execute.return_value = {
        "id": "gm-999",
        "threadId": "th-999",
        "snippet": "Please review the attached contract",
        "labelIds": ["INBOX", "UNREAD"],
        "payload": {
            "headers": [
                {"name": "From", "value": "Legal Team <legal@partner.io>"},
                {"name": "To", "value": "live@gmail.com"},
                {"name": "Subject", "value": "Contract Review"},
            ],
            "mimeType": "text/plain",
            "body": {"data": body_b64},
        },
    }

    with patch("app.services.gmail_service.build_gmail_client", return_value=mock_service):
        res = sync_gmail_for_user(db, user, account)

    assert res["mode"] == "incremental"
    assert res["new_count"] == 1
    stored = db.query(Email).filter(Email.user_id == user.id, Email.gmail_id == "gm-999").first()
    assert stored is not None
    assert stored.subject == "Contract Review"
    assert account.history_id == "1005"
    db.close()


def test_html_email_sanitization_strips_styles_and_entities():
    from app.core.security import html_to_clean_text, sanitize_html_email

    raw_html = (
        "<html><head><style>.btn { color: #fff; background: blue; }</style></head>"
        "<body><!-- outlook comment --><p>Hello <b>Alex</b> &amp; team&#39;s</p>"
        "<table><tr><th>Item</th><th>Qty</th></tr><tr><td>Report</td><td>2</td></tr></table>"
        "</body></html>"
    )
    sanitized = sanitize_html_email(raw_html)
    assert ".btn" not in sanitized
    assert "color: #fff" not in sanitized
    assert "outlook comment" not in sanitized
    assert "<b>Alex</b>" in sanitized
    assert "<table>" in sanitized

    clean_txt = html_to_clean_text(raw_html)
    assert ".btn" not in clean_txt
    assert "<b>" not in clean_txt
    assert "<table>" not in clean_txt
    assert "Alex" in clean_txt
    assert "team's" in clean_txt
    assert "Report" in clean_txt

    escaped = "&lt;table&gt;&lt;tr&gt;&lt;td&gt;Invoice #1&lt;/td&gt;&lt;/tr&gt;&lt;/table&gt;"
    clean_esc_txt = html_to_clean_text(escaped)
    assert "<table" not in clean_esc_txt
    assert "Invoice #1" in clean_esc_txt
