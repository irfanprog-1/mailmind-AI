from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.agent import tools
from app.agent.hybrid_agent import run_automatic_pipeline_for_email
from app.core.database import get_db
from app.core.security import get_current_user, html_to_clean_text, sanitize_html_email
from app.models.db_models import ConnectedAccount, Email, EmailAnalysis, Profile
from app.models.schemas import (
    ArchiveRequest,
    DraftOrSendRequest,
    EmailAnalysisOut,
    EmailOut,
    GenerateReplyRequest,
    LabelRequest,
    SummaryStyle,
)
from app.services.gmail_service import (
    apply_label_to_email,
    archive_email_message,
    create_gmail_draft,
    send_gmail_email,
    sync_gmail_for_user,
)

router = APIRouter(prefix="/emails", tags=["Emails"])


def _to_email_out(e: Email) -> EmailOut:
    a = e.analysis
    analysis_out = None
    if a:
        analysis_out = EmailAnalysisOut(
            category=a.category,
            priority_score=a.priority_score,
            urgency_level=a.urgency_level,
            reason=a.reason,
            reply_required=a.reply_required,
            action_required=a.action_required,
            summary_short=a.summary_short,
            summary_detailed=a.summary_detailed,
            summary_action=a.summary_action,
            key_points=a.key_points or [],
            dates_deadlines=a.dates_deadlines or [],
            next_steps=a.next_steps or [],
            analyzed_at=a.analyzed_at,
        )
    clean_body_text = html_to_clean_text(e.body_text) if e.body_text else ""
    clean_snippet = html_to_clean_text(e.snippet) if e.snippet else ""
    safe_html = sanitize_html_email(e.body_html_sanitized) if e.body_html_sanitized else ""

    return EmailOut(
        id=e.id,
        gmail_id=e.gmail_id,
        thread_id=e.thread_id,
        sender_name=e.sender_name,
        sender_email=e.sender_email,
        recipient_email=e.recipient_email,
        subject=e.subject,
        snippet=clean_snippet,
        body_text=clean_body_text or clean_snippet,
        body_html_sanitized=safe_html,
        received_at=e.received_at,
        is_unread=e.is_unread,
        is_starred=e.is_starred,
        is_archived=e.is_archived,
        labels=e.labels or [],
        is_demo=e.is_demo,
        analysis=analysis_out,
    )


def _get_owned_email(db: Session, user: Profile, email_id: str) -> Email:
    email = db.query(Email).filter(Email.id == email_id, Email.user_id == user.id).first()
    if not email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Email not found.")
    return email


@router.get("", response_model=list[EmailOut])
def list_emails(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    unread_only: bool = Query(default=False),
    needs_reply: bool = Query(default=False),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=100),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Email).filter(Email.user_id == user.id)
    if not include_archived:
        query = query.filter(Email.is_archived == False)  # noqa: E712
    if unread_only:
        query = query.filter(Email.is_unread == True)  # noqa: E712
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Email.subject.ilike(like),
                Email.sender_name.ilike(like),
                Email.sender_email.ilike(like),
                Email.body_text.ilike(like),
            )
        )
    if (category and category != "All") or needs_reply:
        query = query.join(EmailAnalysis, EmailAnalysis.email_id == Email.id)
        if category and category != "All":
            query = query.filter(EmailAnalysis.category == category)
        if needs_reply:
            query = query.filter(EmailAnalysis.reply_required == True)  # noqa: E712

    rows = query.order_by(Email.received_at.desc()).limit(limit).all()
    return [_to_email_out(e) for e in rows]


@router.post("/sync")
def sync_inbox(
    force_full: bool = Query(default=False),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    account = (
        db.query(ConnectedAccount)
        .filter(
            ConnectedAccount.user_id == user.id,
            ConnectedAccount.provider == "google",
            ConnectedAccount.is_active == True,  # noqa: E712
        )
        .first()
    )
    if not account:
        # In Demo Mode, analyze any unanalyzed emails so sync button still runs pipeline cleanly
        unanalyzed = (
            db.query(Email)
            .outerjoin(EmailAnalysis, EmailAnalysis.email_id == Email.id)
            .filter(Email.user_id == user.id, EmailAnalysis.id == None)  # noqa: E711
            .all()
        )
        for email_obj in unanalyzed:
            run_automatic_pipeline_for_email(db, user, email_obj)
        return {
            "mode": "demo",
            "new_count": len(unanalyzed),
            "updated_count": 0,
            "message": "Demo inbox verified. Connect Gmail in Settings or Login for live incremental sync.",
        }

    try:
        result = sync_gmail_for_user(db, user, account, force_full=force_full)
        analyzed_results = []
        for email_obj in result["new_emails"]:
            analyzed_results.append(run_automatic_pipeline_for_email(db, user, email_obj))
        return {
            "mode": result["mode"],
            "new_count": result["new_count"],
            "updated_count": result["updated_count"],
            "analyzed": len(analyzed_results),
            "message": f"Gmail synced ({result['mode']}): {result['new_count']} new, {result['updated_count']} updated.",
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc))


@router.get("/{email_id}")
def get_email_detail(
    email_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    thread_msgs = (
        db.query(Email)
        .filter(Email.user_id == user.id, Email.thread_id == email.thread_id)
        .order_by(Email.received_at.asc())
        .all()
    )
    return {
        "email": _to_email_out(email),
        "thread": [_to_email_out(m) for m in thread_msgs],
    }


@router.patch("/{email_id}/read", response_model=EmailOut)
def mark_read_state(
    email_id: str,
    is_unread: bool = Query(...),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    email.is_unread = is_unread
    labels = list(email.labels or [])
    if is_unread and "UNREAD" not in labels:
        labels.append("UNREAD")
    elif not is_unread and "UNREAD" in labels:
        labels.remove("UNREAD")
    email.labels = labels
    db.commit()
    db.refresh(email)
    return _to_email_out(email)


@router.post("/{email_id}/analyze")
def analyze_single_email(
    email_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    result = run_automatic_pipeline_for_email(db, user, email)
    db.refresh(email)
    return {"pipeline_result": result, "email": _to_email_out(email)}


@router.post("/{email_id}/summarize")
def summarize_email_endpoint(
    email_id: str,
    style: SummaryStyle = Query(default="short"),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_owned_email(db, user, email_id)
    return tools.summarize_email(db, user, email_id, style=style)


@router.post("/{email_id}/reply/generate")
def generate_reply_endpoint(
    email_id: str,
    req: GenerateReplyRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_owned_email(db, user, email_id)
    return tools.generate_reply(db, user, email_id, tone=req.tone, instructions=req.instructions)


@router.post("/{email_id}/reply/draft")
def save_draft_endpoint(
    email_id: str,
    req: DraftOrSendRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    return create_gmail_draft(
        db, user, to_email=req.to_email, subject=req.subject, body=req.body, thread_id=email.thread_id
    )


@router.post("/{email_id}/reply/send")
def send_reply_endpoint(
    email_id: str,
    req: DraftOrSendRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    if not req.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user confirmation (confirmed=true) is required before sending any email.",
        )
    return send_gmail_email(
        db,
        user,
        to_email=req.to_email,
        subject=req.subject,
        body=req.body,
        confirmed=req.confirmed,
        thread_id=email.thread_id,
        email_id=email.id,
    )


@router.post("/{email_id}/label", response_model=EmailOut)
def label_email_endpoint(
    email_id: str,
    req: LabelRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    try:
        updated = apply_label_to_email(db, user, email, req.label, confirmed=req.confirmed)
        return _to_email_out(updated)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/{email_id}/archive", response_model=EmailOut)
def archive_email_endpoint(
    email_id: str,
    req: ArchiveRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email = _get_owned_email(db, user, email_id)
    if not req.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user confirmation is required before archiving.",
        )
    updated = archive_email_message(db, user, email, confirmed=True)
    return _to_email_out(updated)
