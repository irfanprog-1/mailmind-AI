from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.db_models import ActionLog, Email, EmailAnalysis, Profile, Task, UserPreference
from app.services.ai_service import ai_service
from app.services.gmail_service import (
    apply_label_to_email,
    archive_email_message,
    create_gmail_draft,
    send_gmail_email,
)


def _get_user_prefs(db: Session, user_id: str) -> Optional[UserPreference]:
    return db.query(UserPreference).filter(UserPreference.user_id == user_id).first()


def _assert_email_ownership(db: Session, user: Profile, email_id: str) -> Email:
    email = (
        db.query(Email)
        .filter(Email.id == email_id, Email.user_id == user.id)
        .first()
    )
    if not email:
        raise PermissionError("Email not found or access denied.")
    return email


def search_emails(
    db: Session,
    user: Profile,
    query: Optional[str] = None,
    category: Optional[str] = None,
    unread_only: bool = False,
    reply_required_only: bool = False,
    limit: int = 10,
) -> list[dict[str, Any]]:
    q = db.query(Email).filter(Email.user_id == user.id, Email.is_archived == False)  # noqa: E712
    if unread_only:
        q = q.filter(Email.is_unread == True)  # noqa: E712
    if query:
        like = f"%{query.strip()}%"
        q = q.filter(
            or_(
                Email.subject.ilike(like),
                Email.sender_name.ilike(like),
                Email.sender_email.ilike(like),
                Email.body_text.ilike(like),
                Email.snippet.ilike(like),
            )
        )
    if category or reply_required_only:
        q = q.join(EmailAnalysis, EmailAnalysis.email_id == Email.id)
        if category:
            q = q.filter(EmailAnalysis.category.ilike(category))
        if reply_required_only:
            q = q.filter(EmailAnalysis.reply_required == True)  # noqa: E712

    results = q.order_by(Email.received_at.desc()).limit(min(limit, 25)).all()
    out = []
    for e in results:
        a = e.analysis
        out.append(
            {
                "id": e.id,
                "subject": e.subject,
                "sender_name": e.sender_name,
                "sender_email": e.sender_email,
                "received_at": e.received_at.isoformat(),
                "is_unread": e.is_unread,
                "snippet": e.snippet,
                "category": a.category if a else "Other",
                "priority_score": a.priority_score if a else 5,
                "urgency_level": a.urgency_level if a else "Medium",
                "reply_required": a.reply_required if a else False,
                "summary_short": a.summary_short if a else e.snippet,
            }
        )
    return out


def get_email(db: Session, user: Profile, email_id: str) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    a = e.analysis
    return {
        "id": e.id,
        "thread_id": e.thread_id,
        "subject": e.subject,
        "sender_name": e.sender_name,
        "sender_email": e.sender_email,
        "received_at": e.received_at.isoformat(),
        "body_text": e.body_text[:4000],
        "is_unread": e.is_unread,
        "labels": e.labels,
        "analysis": {
            "category": a.category if a else "Other",
            "priority_score": a.priority_score if a else 5,
            "urgency_level": a.urgency_level if a else "Medium",
            "reply_required": a.reply_required if a else False,
            "summary_short": a.summary_short if a else "",
        },
    }


def summarize_email(
    db: Session, user: Profile, email_id: str, style: str = "short"
) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    thread_msgs = (
        db.query(Email)
        .filter(Email.user_id == user.id, Email.thread_id == e.thread_id)
        .order_by(Email.received_at.asc())
        .all()
    )
    pref = _get_user_prefs(db, user.id)
    summ = ai_service.summarize_thread(
        [
            {
                "subject": m.subject,
                "sender_name": m.sender_name,
                "sender_email": m.sender_email,
                "received_at": m.received_at,
                "body_text": m.body_text,
                "snippet": m.snippet,
            }
            for m in thread_msgs
        ],
        provider_name=pref.ai_provider if pref else None,
        model_override=pref.ai_model if pref and pref.ai_model else None,
    )
    if e.analysis:
        e.analysis.summary_short = summ.summary_short
        e.analysis.summary_detailed = summ.summary_detailed
        e.analysis.summary_action = summ.summary_action
        e.analysis.key_points = summ.important_points
        e.analysis.dates_deadlines = summ.dates_and_deadlines
        e.analysis.next_steps = summ.suggested_next_steps
        db.commit()

    chosen = summ.summary_short
    if style == "detailed":
        chosen = summ.summary_detailed
    elif style == "action":
        chosen = summ.summary_action

    return {
        "email_id": e.id,
        "subject": e.subject,
        "summary": chosen,
        "important_points": summ.important_points,
        "dates_and_deadlines": summ.dates_and_deadlines,
        "required_actions": summ.required_actions,
        "suggested_next_steps": summ.suggested_next_steps,
    }


def classify_email(db: Session, user: Profile, email_id: str) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    pref = _get_user_prefs(db, user.id)
    cls = ai_service.classify_email(
        subject=e.subject,
        sender=f"{e.sender_name} <{e.sender_email}>",
        received_at=e.received_at,
        body=e.body_text,
        provider_name=pref.ai_provider if pref else None,
        model_override=pref.ai_model if pref and pref.ai_model else None,
    )
    if e.analysis:
        e.analysis.category = cls.category
        e.analysis.priority_score = cls.priority
        e.analysis.urgency_level = cls.urgency
        e.analysis.reason = cls.reason
        e.analysis.reply_required = cls.reply_required
        e.analysis.action_required = cls.action_required
        e.analysis.analyzed_at = datetime.now(timezone.utc)
    else:
        db.add(
            EmailAnalysis(
                email_id=e.id,
                user_id=user.id,
                category=cls.category,
                priority_score=cls.priority,
                urgency_level=cls.urgency,
                reason=cls.reason,
                reply_required=cls.reply_required,
                action_required=cls.action_required,
            )
        )
    db.commit()
    return cls.model_dump()


def generate_reply(
    db: Session,
    user: Profile,
    email_id: str,
    tone: Optional[str] = None,
    instructions: Optional[str] = None,
) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    pref = _get_user_prefs(db, user.id)
    chosen_tone = tone or (pref.default_reply_tone if pref else "Professional")
    thread_msgs = (
        db.query(Email)
        .filter(Email.user_id == user.id, Email.thread_id == e.thread_id)
        .order_by(Email.received_at.asc())
        .all()
    )
    reply = ai_service.generate_reply(
        thread_emails=[
            {
                "subject": m.subject,
                "sender_name": m.sender_name,
                "sender_email": m.sender_email,
                "received_at": m.received_at,
                "body_text": m.body_text,
                "snippet": m.snippet,
            }
            for m in thread_msgs
        ],
        tone=chosen_tone,
        user_name=user.full_name or user.email.split("@")[0],
        instructions=instructions,
        provider_name=pref.ai_provider if pref else None,
        model_override=pref.ai_model if pref and pref.ai_model else None,
    )
    return {
        "email_id": e.id,
        "to_email": e.sender_email,
        "thread_id": e.thread_id,
        "subject": reply.subject,
        "body": reply.body,
        "tone": reply.tone,
        "notes": reply.notes,
    }


def extract_tasks(db: Session, user: Profile, email_id: str) -> list[dict[str, Any]]:
    e = _assert_email_ownership(db, user, email_id)
    pref = _get_user_prefs(db, user.id)
    res = ai_service.extract_tasks(
        subject=e.subject,
        sender=e.sender_email,
        received_at=e.received_at,
        body=e.body_text,
        user_timezone=user.timezone,
        provider_name=pref.ai_provider if pref else None,
        model_override=pref.ai_model if pref and pref.ai_model else None,
    )
    created_items = []
    for item in res.tasks:
        existing = (
            db.query(Task)
            .filter(Task.user_id == user.id, Task.email_id == e.id, Task.title == item.task)
            .first()
        )
        if existing:
            created_items.append({"id": existing.id, "title": existing.title, "priority": existing.priority})
            continue
        deadline_dt = None
        if item.deadline:
            try:
                deadline_dt = datetime.fromisoformat(item.deadline)
            except Exception:
                pass
        t = Task(
            user_id=user.id,
            email_id=e.id,
            title=item.task,
            description=item.description,
            source_subject=e.subject,
            source_sender=e.sender_email,
            deadline=deadline_dt,
            deadline_uncertain=item.deadline_uncertain,
            priority=item.priority,
            status=item.status,
            is_demo=e.is_demo,
        )
        db.add(t)
        db.flush()
        created_items.append(
            {
                "id": t.id,
                "title": t.title,
                "deadline": t.deadline.isoformat() if t.deadline else None,
                "deadline_uncertain": t.deadline_uncertain,
                "priority": t.priority,
            }
        )
    db.commit()
    return created_items


def create_draft(
    db: Session,
    user: Profile,
    to_email: str,
    subject: str,
    body: str,
    email_id: Optional[str] = None,
) -> dict[str, Any]:
    thread_id = None
    if email_id:
        e = _assert_email_ownership(db, user, email_id)
        thread_id = e.thread_id
    return create_gmail_draft(db, user, to_email, subject, body, thread_id=thread_id)


def send_approved_email(
    db: Session,
    user: Profile,
    to_email: str,
    subject: str,
    body: str,
    confirmed: bool,
    email_id: Optional[str] = None,
) -> dict[str, Any]:
    if not confirmed:
        raise PermissionError("Sending emails ALWAYS requires explicit user confirmation.")
    thread_id = None
    if email_id:
        e = _assert_email_ownership(db, user, email_id)
        thread_id = e.thread_id
    return send_gmail_email(
        db,
        user,
        to_email=to_email,
        subject=subject,
        body=body,
        confirmed=True,
        thread_id=thread_id,
        email_id=email_id,
    )


def apply_label(
    db: Session,
    user: Profile,
    email_id: str,
    label: str,
    confirmed: bool = False,
) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    pref = _get_user_prefs(db, user.id)
    needs_confirm = pref.confirm_before_label if pref else True
    if needs_confirm and not confirmed:
        raise PermissionError("Explicit user confirmation is required before applying labels.")
    updated = apply_label_to_email(db, user, e, label, confirmed=True)
    return {"email_id": updated.id, "labels": updated.labels}


def archive_email(
    db: Session,
    user: Profile,
    email_id: str,
    confirmed: bool = False,
) -> dict[str, Any]:
    e = _assert_email_ownership(db, user, email_id)
    if not confirmed:
        raise PermissionError("Explicit user confirmation is required before archiving emails.")
    updated = archive_email_message(db, user, e, confirmed=True)
    db.add(
        ActionLog(
            user_id=user.id,
            email_id=updated.id,
            action_type="agent_archive_email",
            status="completed",
            details={"subject": updated.subject},
        )
    )
    db.commit()
    return {"email_id": updated.id, "archived": updated.is_archived}
