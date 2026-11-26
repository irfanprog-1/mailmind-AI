from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models.db_models import Email, EmailAnalysis, Profile, Task, UserPreference
from app.services.ai_service import ai_service


def seed_demo_workspace(db: Session, user: Profile) -> None:
    """
    Populate realistic demo emails so users can evaluate MailMind AI immediately
    when in Demo Mode. Every demo record is explicitly flagged with is_demo=True.
    """
    existing = db.query(Email).filter(Email.user_id == user.id).count()
    if existing > 0:
        return

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
        db.commit()

    now = datetime.now(timezone.utc)
    demo_messages = [
        {
            "gmail_id": "demo-msg-001",
            "thread_id": "demo-thread-001",
            "sender_name": "Dr. Elena Vance",
            "sender_email": "evance@university.edu",
            "subject": "Final Capstone Project Report & Hackathon Demo Submission",
            "received_at": now - timedelta(hours=2),
            "is_unread": True,
            "is_starred": True,
            "labels": ["INBOX", "UNREAD", "STARRED"],
            "body": (
                "Hi team,\n\n"
                "Please submit the final capstone project report and architecture PDF by Friday at 5:00 PM. "
                "Also let me know if your group will present live during Monday's hackathon showcase.\n\n"
                "Make sure to include your evaluation metrics and security overview.\n\n"
                "Best,\nDr. Elena Vance"
            ),
        },
        {
            "gmail_id": "demo-msg-002",
            "thread_id": "demo-thread-002",
            "sender_name": "Marcus Chen",
            "sender_email": "marcus.chen@acme-cloud.io",
            "subject": "Re: Q4 API Gateway Migration & Client Sign-off",
            "received_at": now - timedelta(hours=5),
            "is_unread": True,
            "is_starred": False,
            "labels": ["INBOX", "UNREAD"],
            "body": (
                "Hey,\n\n"
                "Thanks for sending over the staging benchmark results yesterday. "
                "Could you review the updated SLA appendix and confirm our deployment window tomorrow at 2:00 PM? "
                "Our client VP is waiting on final sign-off before end of day.\n\n"
                "Cheers,\nMarcus"
            ),
        },
        {
            "gmail_id": "demo-msg-002b",
            "thread_id": "demo-thread-002",
            "sender_name": "Marcus Chen",
            "sender_email": "marcus.chen@acme-cloud.io",
            "subject": "Q4 API Gateway Migration & Client Sign-off",
            "received_at": now - timedelta(days=1, hours=3),
            "is_unread": False,
            "is_starred": False,
            "labels": ["INBOX"],
            "body": (
                "Hi,\n\n"
                "Here is the initial rollout checklist for the Q4 API gateway migration. "
                "Let's target staging validation first before looping in the client team.\n\n"
                "Marcus"
            ),
        },
        {
            "gmail_id": "demo-msg-003",
            "thread_id": "demo-thread-003",
            "sender_name": "GitHub Security",
            "sender_email": "noreply@github.com",
            "subject": "[Security Alert] New OAuth application authorized on your account",
            "received_at": now - timedelta(hours=8),
            "is_unread": True,
            "is_starred": False,
            "labels": ["INBOX", "UNREAD"],
            "body": (
                "Hello,\n\n"
                "A third-party OAuth token was recently authorized for your GitHub account. "
                "Please review your authorized applications in Account Settings if you did not initiate this request."
            ),
        },
        {
            "gmail_id": "demo-msg-004",
            "thread_id": "demo-thread-004",
            "sender_name": "Priya Nair",
            "sender_email": "priya@hackglobal.org",
            "subject": "Hackathon Mentorship Slot & Pitch Deck Feedback",
            "received_at": now - timedelta(days=1, hours=6),
            "is_unread": False,
            "is_starred": True,
            "labels": ["INBOX", "STARRED"],
            "body": (
                "Hi there!\n\n"
                "Your hackathon mentor session is confirmed for Thursday at 3:00 PM. "
                "Please upload your draft pitch deck at least 2 hours before the call so we can focus on your live demo flow.\n\n"
                "See you soon,\nPriya"
            ),
        },
        {
            "gmail_id": "demo-msg-005",
            "thread_id": "demo-thread-005",
            "sender_name": "Figma Design",
            "sender_email": "updates@figma.com",
            "subject": "Weekly Digest: 4 new comments on MailMind UI Kit",
            "received_at": now - timedelta(days=2),
            "is_unread": False,
            "is_starred": False,
            "labels": ["INBOX"],
            "body": (
                "Your team left 4 new comments on MailMind SaaS Dashboard v2. "
                "Open Figma to inspect typography tokens and card spacing updates."
            ),
        },
        {
            "gmail_id": "demo-msg-006",
            "thread_id": "demo-thread-006",
            "sender_name": "CloudMart Deals",
            "sender_email": "offers@cloudmart.shop",
            "subject": "Flash Sale: 40% Off Mechanical Keyboards This Weekend!",
            "received_at": now - timedelta(days=2, hours=10),
            "is_unread": False,
            "is_starred": False,
            "labels": ["INBOX", "CATEGORY_PROMOTIONS"],
            "body": (
                "Upgrade your desk setup today with 40% off wireless mechanical keyboards. "
                "Use code DESK40 at checkout. Unsubscribe anytime."
            ),
        },
        {
            "gmail_id": "demo-msg-007",
            "thread_id": "demo-thread-007",
            "sender_name": "Maya Lin",
            "sender_email": "maya.lin@gmail.com",
            "subject": "Weekend coffee & post-hackathon celebration?",
            "received_at": now - timedelta(days=3),
            "is_unread": True,
            "is_starred": False,
            "labels": ["INBOX", "UNREAD"],
            "body": (
                "Hey!\n\n"
                "Are you free Saturday morning for coffee near downtown? Would love to catch up after your hackathon demo!\n\n"
                "- Maya"
            ),
        },
        {
            "gmail_id": "demo-msg-008",
            "thread_id": "demo-thread-008",
            "sender_name": "LinkedIn",
            "sender_email": "notifications@linkedin.com",
            "subject": "3 people viewed your profile this week",
            "received_at": now - timedelta(days=4),
            "is_unread": False,
            "is_starred": False,
            "labels": ["INBOX", "CATEGORY_SOCIAL"],
            "body": (
                "Your profile appeared in 12 searches this week. See who viewed your profile on LinkedIn."
            ),
        },
    ]

    for item in demo_messages:
        email_obj = Email(
            user_id=user.id,
            gmail_id=item["gmail_id"],
            thread_id=item["thread_id"],
            sender_name=item["sender_name"],
            sender_email=item["sender_email"],
            recipient_email=user.email,
            subject=item["subject"],
            snippet=item["body"][:140].replace("\n", " "),
            body_text=item["body"],
            body_html_sanitized=f"<p>{item['body'].replace(chr(10), '<br/>')}</p>",
            received_at=item["received_at"],
            is_unread=item["is_unread"],
            is_starred=item["is_starred"],
            is_archived=False,
            labels=item["labels"],
            is_demo=True,
        )
        db.add(email_obj)
        db.flush()

        # Run real AI classification/summarization/extraction pipeline on the content
        cls = ai_service.classify_email(
            subject=email_obj.subject,
            sender=f"{email_obj.sender_name} <{email_obj.sender_email}>",
            received_at=email_obj.received_at,
            body=email_obj.body_text,
        )
        summ = ai_service.summarize_thread(
            [
                {
                    "subject": email_obj.subject,
                    "sender_name": email_obj.sender_name,
                    "sender_email": email_obj.sender_email,
                    "received_at": email_obj.received_at,
                    "body_text": email_obj.body_text,
                    "snippet": email_obj.snippet,
                }
            ]
        )
        analysis = EmailAnalysis(
            email_id=email_obj.id,
            user_id=user.id,
            category=cls.category,
            priority_score=cls.priority,
            urgency_level=cls.urgency,
            reason=cls.reason,
            reply_required=cls.reply_required,
            action_required=cls.action_required,
            summary_short=summ.summary_short,
            summary_detailed=summ.summary_detailed,
            summary_action=summ.summary_action,
            key_points=summ.important_points,
            dates_deadlines=summ.dates_and_deadlines,
            next_steps=summ.suggested_next_steps,
        )
        db.add(analysis)

        extracted = ai_service.extract_tasks(
            subject=email_obj.subject,
            sender=email_obj.sender_email,
            received_at=email_obj.received_at,
            body=email_obj.body_text,
            user_timezone=user.timezone,
        )
        for t in extracted.tasks:
            deadline_dt = None
            if t.deadline:
                try:
                    deadline_dt = datetime.fromisoformat(t.deadline)
                except Exception:
                    pass
            db.add(
                Task(
                    user_id=user.id,
                    email_id=email_obj.id,
                    title=t.task,
                    description=t.description,
                    source_subject=email_obj.subject,
                    source_sender=email_obj.sender_email,
                    deadline=deadline_dt,
                    deadline_uncertain=t.deadline_uncertain,
                    priority=t.priority,
                    status=t.status,
                    is_demo=True,
                )
            )

    db.commit()
