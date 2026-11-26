from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.emails import _to_email_out
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import ConnectedAccount, Email, EmailAnalysis, Profile, Task, UserPreference
from app.models.schemas import AnalyticsOut, DailyBriefingOut, NotificationOut
from app.services.ai_service import ai_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard & Analytics"])


@router.get("/briefing", response_model=DailyBriefingOut)
def get_daily_briefing(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    emails = (
        db.query(Email)
        .filter(Email.user_id == user.id, Email.is_archived == False)  # noqa: E712
        .order_by(Email.received_at.desc())
        .all()
    )
    tasks = db.query(Task).filter(Task.user_id == user.id).all()

    total_emails = len(emails)
    unread_emails = sum(1 for e in emails if e.is_unread)
    important_emails = sum(
        1
        for e in emails
        if e.analysis and (e.analysis.priority_score >= 7 or e.analysis.category == "Important")
    )
    pending_replies = sum(1 for e in emails if e.analysis and e.analysis.reply_required)

    now = datetime.now(timezone.utc)
    upcoming_deadlines = sum(
        1
        for t in tasks
        if t.status == "Pending"
        and t.deadline is not None
        and (t.deadline if t.deadline.tzinfo else t.deadline.replace(tzinfo=timezone.utc))
        >= now - timedelta(days=1)
    )
    tasks_extracted = len(tasks)

    ranked = sorted(
        emails,
        key=lambda e: (
            e.analysis.priority_score if e.analysis else 5,
            1 if e.is_unread else 0,
            e.received_at.timestamp(),
        ),
        reverse=True,
    )
    top3 = ranked[:3]

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    metrics = {
        "total_emails": total_emails,
        "unread_emails": unread_emails,
        "important_emails": important_emails,
        "pending_replies": pending_replies,
        "upcoming_deadlines": upcoming_deadlines,
        "tasks_extracted": tasks_extracted,
    }
    briefing_text = ai_service.generate_daily_briefing(
        metrics=metrics,
        top_emails=[
            {
                "subject": e.subject,
                "sender_name": e.sender_name,
                "sender_email": e.sender_email,
                "priority_score": e.analysis.priority_score if e.analysis else 5,
                "category": e.analysis.category if e.analysis else "Other",
            }
            for e in top3
        ],
        user_name=(user.full_name or user.email.split("@")[0]).split()[0],
        provider_name=pref.ai_provider if pref else None,
        model_override=pref.ai_model if pref and pref.ai_model else None,
    )

    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.is_active == True)  # noqa: E712
        .first()
    )

    return DailyBriefingOut(
        **metrics,
        briefing_text=briefing_text,
        top_attention_emails=[_to_email_out(e) for e in top3],
        mode="live" if account else "demo",
    )


@router.get("/analytics", response_model=AnalyticsOut)
def get_analytics(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    emails = db.query(Email).filter(Email.user_id == user.id).all()
    tasks = db.query(Task).filter(Task.user_id == user.id).all()

    # Emails over time (last 7 days)
    today = datetime.now(timezone.utc).date()
    day_buckets: dict[str, dict[str, int]] = {}
    for offset in range(6, -1, -1):
        d = (today - timedelta(days=offset)).isoformat()
        day_buckets[d] = {"received": 0, "important": 0}

    cat_counts: Counter[str] = Counter()
    important_count = 0
    normal_count = 0
    unread_count = 0
    read_count = 0

    for e in emails:
        d_str = e.received_at.date().isoformat()
        is_imp = bool(
            e.analysis and (e.analysis.priority_score >= 7 or e.analysis.category == "Important")
        )
        if d_str in day_buckets:
            day_buckets[d_str]["received"] += 1
            if is_imp:
                day_buckets[d_str]["important"] += 1

        cat = e.analysis.category if e.analysis else "Other"
        cat_counts[cat] += 1
        if is_imp:
            important_count += 1
        else:
            normal_count += 1
        if e.is_unread:
            unread_count += 1
        else:
            read_count += 1

    emails_over_time = [
        {"date": k[5:], "total": v["received"], "important": v["important"]}
        for k, v in day_buckets.items()
    ]
    category_distribution = [
        {"name": cat, "value": count} for cat, count in cat_counts.most_common()
    ]
    important_vs_normal = [
        {"name": "Important", "value": important_count},
        {"name": "Normal", "value": normal_count},
    ]
    unread_vs_read = [
        {"name": "Unread", "value": unread_count},
        {"name": "Read", "value": read_count},
    ]

    completed_tasks = sum(1 for t in tasks if t.status == "Completed")
    pending_tasks = sum(1 for t in tasks if t.status != "Completed")
    tasks_completed_vs_pending = [
        {"name": "Completed", "value": completed_tasks},
        {"name": "Pending", "value": pending_tasks},
    ]

    # Activity trends by urgency level
    urgency_counts: Counter[str] = Counter(
        (e.analysis.urgency_level if e.analysis else "Medium") for e in emails
    )
    activity_trends = [
        {"urgency": u, "count": urgency_counts.get(u, 0)}
        for u in ["High", "Medium", "Low"]
    ]

    return AnalyticsOut(
        emails_over_time=emails_over_time,
        category_distribution=category_distribution,
        important_vs_normal=important_vs_normal,
        unread_vs_read=unread_vs_read,
        tasks_completed_vs_pending=tasks_completed_vs_pending,
        activity_trends=activity_trends,
    )


@router.get("/notifications", response_model=list[NotificationOut])
def get_notifications(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notifs: list[NotificationOut] = []
    high_emails = (
        db.query(Email)
        .join(EmailAnalysis, EmailAnalysis.email_id == Email.id)
        .filter(
            Email.user_id == user.id,
            Email.is_archived == False,  # noqa: E712
            EmailAnalysis.priority_score >= 8,
        )
        .order_by(Email.received_at.desc())
        .limit(5)
        .all()
    )
    for e in high_emails:
        notifs.append(
            NotificationOut(
                id=f"email-{e.id}",
                title=f"High Priority: {e.subject[:48]}",
                message=e.analysis.reason if e.analysis else e.snippet,
                level="high",
                email_id=e.id,
                created_at=e.received_at,
            )
        )

    pending_tasks = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.status == "Pending", Task.deadline != None)  # noqa: E711
        .order_by(Task.deadline.asc())
        .limit(4)
        .all()
    )
    for t in pending_tasks:
        notifs.append(
            NotificationOut(
                id=f"task-{t.id}",
                title=f"Deadline: {t.title[:48]}",
                message=f"Due {t.deadline.strftime('%b %d, %H:%M UTC') if t.deadline else 'Soon'}",
                level="medium",
                email_id=t.email_id,
                created_at=t.created_at,
            )
        )
    return notifs
