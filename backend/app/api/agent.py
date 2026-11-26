from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.agent import tools
from app.agent.hybrid_agent import HybridConversationalAgent
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import AgentConversation, AgentMessage, Profile
from app.models.schemas import (
    AgentChatRequest,
    AgentConversationOut,
    AgentMessageOut,
    ApproveActionRequest,
    PendingActionOut,
)

router = APIRouter(prefix="/agent", tags=["Hybrid AI Agent"])


def _to_msg_out(m: AgentMessage) -> AgentMessageOut:
    pa = PendingActionOut(**m.pending_action) if m.pending_action else None
    return AgentMessageOut(
        id=m.id,
        role=m.role,
        content=m.content,
        tool_calls=m.tool_calls or [],
        pending_action=pa,
        created_at=m.created_at,
    )


@router.get("/conversations", response_model=list[AgentConversationOut])
def list_conversations(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    convs = (
        db.query(AgentConversation)
        .filter(AgentConversation.user_id == user.id)
        .order_by(AgentConversation.updated_at.desc())
        .limit(20)
        .all()
    )
    return [
        AgentConversationOut(
            id=c.id, title=c.title, created_at=c.created_at, updated_at=c.updated_at
        )
        for c in convs
    ]


@router.get("/conversations/{conversation_id}/messages", response_model=list[AgentMessageOut])
def get_conversation_messages(
    conversation_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AgentConversation)
        .filter(AgentConversation.id == conversation_id, AgentConversation.user_id == user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    msgs = (
        db.query(AgentMessage)
        .filter(AgentMessage.conversation_id == conv.id, AgentMessage.user_id == user.id)
        .order_by(AgentMessage.created_at.asc())
        .all()
    )
    return [_to_msg_out(m) for m in msgs]


@router.post("/chat")
def chat_with_agent(
    req: AgentChatRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if req.conversation_id:
        conv = (
            db.query(AgentConversation)
            .filter(
                AgentConversation.id == req.conversation_id,
                AgentConversation.user_id == user.id,
            )
            .first()
        )
        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    else:
        title = req.message.strip()[:60]
        conv = AgentConversation(user_id=user.id, title=title)
        db.add(conv)
        db.commit()
        db.refresh(conv)

    user_msg = AgentMessage(
        conversation_id=conv.id,
        user_id=user.id,
        role="user",
        content=req.message.strip(),
    )
    db.add(user_msg)
    db.commit()

    agent = HybridConversationalAgent(db, user)
    result = agent.run(req.message.strip())

    assistant_msg = AgentMessage(
        conversation_id=conv.id,
        user_id=user.id,
        role="assistant",
        content=result["content"],
        tool_calls=result["tool_calls"],
        pending_action=result["pending_action"],
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return {
        "conversation_id": conv.id,
        "message": _to_msg_out(assistant_msg),
    }


@router.post("/approve")
def approve_agent_action(
    req: ApproveActionRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = (
        db.query(AgentMessage)
        .filter(AgentMessage.id == req.message_id, AgentMessage.user_id == user.id)
        .first()
    )
    if not msg or not msg.pending_action:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Pending action not found."
        )

    pending = dict(msg.pending_action)
    if pending.get("action_id") != req.action_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Action ID mismatch.")

    if not req.approved:
        msg.pending_action = None
        follow_up = AgentMessage(
            conversation_id=msg.conversation_id,
            user_id=user.id,
            role="assistant",
            content="Action cancelled. No changes were made to your inbox.",
        )
        db.add(follow_up)
        db.commit()
        db.refresh(follow_up)
        return {"executed": False, "message": _to_msg_out(follow_up)}

    payload = dict(pending.get("payload", {}))
    if req.edited_payload:
        payload.update(req.edited_payload)

    action_type = pending.get("action_type")
    outcome_text = ""

    try:
        if action_type == "send_email":
            res = tools.send_approved_email(
                db,
                user,
                to_email=payload["to_email"],
                subject=payload["subject"],
                body=payload["body"],
                confirmed=True,
                email_id=payload.get("email_id"),
            )
            outcome_text = f"Approved email sent to **{payload['to_email']}** (`{res.get('mode')}` mode)."
        elif action_type == "create_draft":
            res = tools.create_draft(
                db,
                user,
                to_email=payload["to_email"],
                subject=payload["subject"],
                body=payload["body"],
                email_id=payload.get("email_id"),
            )
            outcome_text = f"Draft saved for **{payload['to_email']}** (Draft ID: `{res.get('draft_id')}`)."
        elif action_type == "archive_email":
            res = tools.archive_email(
                db, user, email_id=payload["email_id"], confirmed=True
            )
            outcome_text = f"Archived email **{payload.get('subject', res['email_id'])}**."
        elif action_type == "apply_label":
            res = tools.apply_label(
                db,
                user,
                email_id=payload["email_id"],
                label=payload["label"],
                confirmed=True,
            )
            outcome_text = f"Applied label **{payload['label']}** to email."
        else:
            raise HTTPException(status_code=400, detail="Unsupported action type.")
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))

    msg.pending_action = None
    follow_up = AgentMessage(
        conversation_id=msg.conversation_id,
        user_id=user.id,
        role="assistant",
        content=outcome_text,
    )
    db.add(follow_up)
    db.commit()
    db.refresh(follow_up)
    return {"executed": True, "message": _to_msg_out(follow_up)}
