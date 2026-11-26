import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Optional, TypedDict

from langgraph.graph import END, StateGraph
from sqlalchemy.orm import Session

from app.agent import tools
from app.models.db_models import ActionLog, Email, EmailAnalysis, Profile, Task, UserPreference
from app.services.ai_service import SYSTEM_SECURITY_PREAMBLE, ai_service

logger = logging.getLogger("mailmind.agent")


# ==============================================================================
# A. AUTOMATIC MODE PIPELINE
# ==============================================================================
def run_automatic_pipeline_for_email(db: Session, user: Profile, email: Email) -> dict[str, Any]:
    """
    Runs automatically when new emails arrive during Gmail sync:
    1. Classify email (category, priority, urgency, reply_required, action_required)
    2. Summarize email/thread chronologically
    3. Extract actionable tasks & resolve deadlines
    4. Record notification/action log if high priority
    """
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    provider_name = pref.ai_provider if pref else None
    model_override = pref.ai_model if pref and pref.ai_model else None

    cls = ai_service.classify_email(
        subject=email.subject,
        sender=f"{email.sender_name} <{email.sender_email}>",
        received_at=email.received_at,
        body=email.body_text,
        provider_name=provider_name,
        model_override=model_override,
    )

    thread_msgs = (
        db.query(Email)
        .filter(Email.user_id == user.id, Email.thread_id == email.thread_id)
        .order_by(Email.received_at.asc())
        .all()
    )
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
        provider_name=provider_name,
        model_override=model_override,
    )

    existing_analysis = (
        db.query(EmailAnalysis).filter(EmailAnalysis.email_id == email.id).first()
    )
    if existing_analysis:
        analysis = existing_analysis
    else:
        analysis = EmailAnalysis(email_id=email.id, user_id=user.id)
        db.add(analysis)

    analysis.category = cls.category
    analysis.priority_score = cls.priority
    analysis.urgency_level = cls.urgency
    analysis.reason = cls.reason
    analysis.reply_required = cls.reply_required
    analysis.action_required = cls.action_required
    analysis.summary_short = summ.summary_short
    analysis.summary_detailed = summ.summary_detailed
    analysis.summary_action = summ.summary_action
    analysis.key_points = summ.important_points
    analysis.dates_deadlines = summ.dates_and_deadlines
    analysis.next_steps = summ.suggested_next_steps
    analysis.analyzed_at = datetime.now(timezone.utc)

    extracted = ai_service.extract_tasks(
        subject=email.subject,
        sender=email.sender_email,
        received_at=email.received_at,
        body=email.body_text,
        user_timezone=user.timezone,
        provider_name=provider_name,
        model_override=model_override,
    )
    tasks_created = 0
    for item in extracted.tasks:
        dup = (
            db.query(Task)
            .filter(Task.user_id == user.id, Task.email_id == email.id, Task.title == item.task)
            .first()
        )
        if dup:
            continue
        deadline_dt = None
        if item.deadline:
            try:
                deadline_dt = datetime.fromisoformat(item.deadline)
            except Exception:
                pass
        db.add(
            Task(
                user_id=user.id,
                email_id=email.id,
                title=item.task,
                description=item.description,
                source_subject=email.subject,
                source_sender=email.sender_email,
                deadline=deadline_dt,
                deadline_uncertain=item.deadline_uncertain,
                priority=item.priority,
                status=item.status,
                is_demo=email.is_demo,
            )
        )
        tasks_created += 1

    if cls.priority >= 8 or cls.urgency == "High":
        db.add(
            ActionLog(
                user_id=user.id,
                email_id=email.id,
                action_type="high_priority_alert",
                status="notified",
                details={
                    "subject": email.subject,
                    "priority": cls.priority,
                    "category": cls.category,
                },
            )
        )

    db.commit()
    return {
        "email_id": email.id,
        "category": cls.category,
        "priority": cls.priority,
        "tasks_created": tasks_created,
    }


# ==============================================================================
# B. CONVERSATIONAL MODE AGENT (LangGraph multi-step workflow + Approval Gate)
# ==============================================================================
class AgentState(TypedDict):
    user_message: str
    intent: str
    search_query: Optional[str]
    tool_calls: list[dict[str, Any]]
    tool_results: dict[str, Any]
    pending_action: Optional[dict[str, Any]]
    response_text: str


class HybridConversationalAgent:
    def __init__(self, db: Session, user: Profile):
        self.db = db
        self.user = user
        self.pref = (
            db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
        )
        self.graph = self._build_graph()

    def _build_graph(self):
        workflow = StateGraph(AgentState)
        workflow.add_node("understand_intent", self._node_understand_intent)
        workflow.add_node("execute_tools", self._node_execute_tools)
        workflow.add_node("synthesize_response", self._node_synthesize_response)

        workflow.set_entry_point("understand_intent")
        workflow.add_edge("understand_intent", "execute_tools")
        workflow.add_edge("execute_tools", "synthesize_response")
        workflow.add_edge("synthesize_response", END)
        return workflow.compile()

    def run(self, user_message: str) -> dict[str, Any]:
        initial: AgentState = {
            "user_message": user_message,
            "intent": "general",
            "search_query": None,
            "tool_calls": [],
            "tool_results": {},
            "pending_action": None,
            "response_text": "",
        }
        final_state = self.graph.invoke(initial)
        return {
            "content": final_state["response_text"],
            "tool_calls": final_state["tool_calls"],
            "pending_action": final_state["pending_action"],
        }

    def _node_understand_intent(self, state: AgentState) -> AgentState:
        msg = state["user_message"].strip()
        low = msg.lower()

        provider = ai_service.get_provider(
            self.pref.ai_provider if self.pref else None,
            self.pref.ai_model if self.pref and self.pref.ai_model else None,
        )
        if provider:
            try:
                plan_raw = provider.generate_text(
                    SYSTEM_SECURITY_PREAMBLE,
                    (
                        "Classify the user's email assistant request into JSON with keys: "
                        '{"intent": one of ["summarize_unread", "needs_reply", "upcoming_deadlines", '
                        '"draft_reply", "organize_inbox", "search_emails"], "query": string_or_null}.\n'
                        f"User request: {msg}"
                    ),
                )
                cleaned = plan_raw.strip().strip("`")
                if cleaned.startswith("json"):
                    cleaned = cleaned[4:].strip()
                parsed = json.loads(cleaned)
                state["intent"] = parsed.get("intent", "search_emails")
                state["search_query"] = parsed.get("query")
                return state
            except Exception as exc:
                logger.debug("Intent planner fallback: %s", exc)

        # Deterministic intent routing
        if "unread" in low and ("summar" in low or "show" in low or "what" in low):
            state["intent"] = "summarize_unread"
        elif "need a reply" in low or "needs a reply" in low or "reply" in low and ("which" in low or "pending" in low):
            state["intent"] = "needs_reply"
        elif "deadline" in low or "task" in low or "due" in low:
            state["intent"] = "upcoming_deadlines"
        elif "draft" in low or "write a reply" in low or "reply to" in low or "respond to" in low:
            state["intent"] = "draft_reply"
            for kw in ["project", "capstone", "hackathon", "professor", "client", "migration", "mentor", "coffee"]:
                if kw in low:
                    state["search_query"] = kw
                    break
        elif "organize" in low or "clean" in low or "archive" in low or "label" in low:
            state["intent"] = "organize_inbox"
        else:
            state["intent"] = "search_emails"
            stop = {"find", "all", "emails", "email", "about", "from", "my", "show", "me", "the", "search", "for"}
            words = [w.strip("?.!,\"'") for w in low.split() if w.strip("?.!,\"'") not in stop]
            state["search_query"] = " ".join(words[:4]) if words else None

        return state

    def _node_execute_tools(self, state: AgentState) -> AgentState:
        intent = state["intent"]
        query = state["search_query"]
        calls = list(state["tool_calls"])
        results = dict(state["tool_results"])

        if intent == "summarize_unread":
            emails = tools.search_emails(self.db, self.user, unread_only=True, limit=10)
            calls.append({"tool": "search_emails", "args": {"unread_only": True}, "count": len(emails)})
            summaries = []
            for item in emails[:5]:
                s = tools.summarize_email(self.db, self.user, item["id"], style="short")
                summaries.append(s)
            calls.append({"tool": "summarize_email", "args": {"count": len(summaries)}})
            results["unread_emails"] = emails
            results["summaries"] = summaries

        elif intent == "needs_reply":
            emails = tools.search_emails(self.db, self.user, reply_required_only=True, limit=10)
            calls.append({"tool": "search_emails", "args": {"reply_required_only": True}, "count": len(emails)})
            results["reply_emails"] = emails

        elif intent == "upcoming_deadlines":
            tasks = (
                self.db.query(Task)
                .filter(Task.user_id == self.user.id, Task.status == "Pending")
                .order_by(Task.deadline.asc())
                .limit(12)
                .all()
            )
            calls.append({"tool": "list_pending_tasks", "args": {"status": "Pending"}, "count": len(tasks)})
            results["tasks"] = [
                {
                    "id": t.id,
                    "title": t.title,
                    "priority": t.priority,
                    "deadline": t.deadline.isoformat() if t.deadline else None,
                    "deadline_uncertain": t.deadline_uncertain,
                    "source_subject": t.source_subject,
                }
                for t in tasks
            ]

        elif intent == "draft_reply":
            matches = tools.search_emails(self.db, self.user, query=query, limit=5)
            if not matches:
                matches = tools.search_emails(self.db, self.user, reply_required_only=True, limit=3)
            calls.append({"tool": "search_emails", "args": {"query": query}, "count": len(matches)})
            if matches:
                target = matches[0]
                draft = tools.generate_reply(self.db, self.user, target["id"])
                calls.append({"tool": "generate_reply", "args": {"email_id": target["id"]}})
                results["target_email"] = target
                results["draft"] = draft
                state["pending_action"] = {
                    "action_id": str(uuid.uuid4()),
                    "action_type": "send_email",
                    "title": f"Review & Send Reply to {target['sender_name'] or target['sender_email']}",
                    "description": "Sending an email always requires your explicit approval. You can save as draft or approve sending below.",
                    "payload": {
                        "email_id": target["id"],
                        "to_email": draft["to_email"],
                        "subject": draft["subject"],
                        "body": draft["body"],
                    },
                }

        elif intent == "organize_inbox":
            promo_emails = tools.search_emails(self.db, self.user, category="Promotions", limit=5)
            social_emails = tools.search_emails(self.db, self.user, category="Social", limit=5)
            candidates = promo_emails + social_emails
            calls.append({"tool": "search_emails", "args": {"categories": ["Promotions", "Social"]}, "count": len(candidates)})
            results["organize_candidates"] = candidates
            if candidates:
                first = candidates[0]
                state["pending_action"] = {
                    "action_id": str(uuid.uuid4()),
                    "action_type": "archive_email",
                    "title": f"Archive Low-Priority Email: {first['subject'][:50]}",
                    "description": f"Approve archiving '{first['subject']}' ({first['category']}) from your inbox.",
                    "payload": {
                        "email_id": first["id"],
                        "subject": first["subject"],
                    },
                }

        else:
            matches = tools.search_emails(self.db, self.user, query=query, limit=10)
            calls.append({"tool": "search_emails", "args": {"query": query}, "count": len(matches)})
            results["matches"] = matches

        state["tool_calls"] = calls
        state["tool_results"] = results
        return state

    def _node_synthesize_response(self, state: AgentState) -> AgentState:
        intent = state["intent"]
        res = state["tool_results"]

        provider = ai_service.get_provider(
            self.pref.ai_provider if self.pref else None,
            self.pref.ai_model if self.pref and self.pref.ai_model else None,
        )

        # For deterministic clarity + zero hallucination, build grounded structured output,
        # and optionally let LLM polish natural wording when configured.
        if intent == "summarize_unread":
            unread = res.get("unread_emails", [])
            if not unread:
                state["response_text"] = "You have no unread emails in your inbox right now."
                return state
            lines = [f"You have **{len(unread)} unread email(s)**. Here are the summaries:"]
            for s in res.get("summaries", []):
                lines.append(f"- **{s['subject']}**: {s['summary']}")
            state["response_text"] = "\n".join(lines)

        elif intent == "needs_reply":
            items = res.get("reply_emails", [])
            if not items:
                state["response_text"] = "Great news — none of your active inbox emails currently require a reply."
                return state
            lines = [f"Found **{len(items)} email(s)** that need a reply:"]
            for e in items:
                lines.append(
                    f"- **{e['subject']}** from {e['sender_name'] or e['sender_email']} "
                    f"(Priority {e['priority_score']}/10 • {e['urgency_level']})"
                )
            state["response_text"] = "\n".join(lines)

        elif intent == "upcoming_deadlines":
            tasks = res.get("tasks", [])
            if not tasks:
                state["response_text"] = "You have no pending tasks or deadlines right now."
                return state
            lines = [f"Here are your **{len(tasks)} pending task(s) & deadlines**:"]
            for t in tasks:
                ddl = t["deadline"][:16].replace("T", " ") if t["deadline"] else ("Uncertain deadline — review needed" if t["deadline_uncertain"] else "No fixed deadline")
                lines.append(f"- **{t['title']}** ({t['priority']} priority) — Due: `{ddl}`")
            state["response_text"] = "\n".join(lines)

        elif intent == "draft_reply":
            draft = res.get("draft")
            target = res.get("target_email")
            if not draft:
                state["response_text"] = "I couldn't find a matching email to reply to. Try specifying the sender or subject."
                return state
            state["response_text"] = (
                f"I've drafted a **{draft['tone']}** reply to **{target['sender_name'] or target['sender_email']}** "
                f"for **\"{target['subject']}\"**.\n\n"
                f"```text\nSubject: {draft['subject']}\n\n{draft['body']}\n```\n\n"
                "Please review the draft below. Sending requires your explicit approval."
            )

        elif intent == "organize_inbox":
            candidates = res.get("organize_candidates", [])
            if not candidates:
                state["response_text"] = "Your inbox is already tidy — no promotional or social clutter found to archive."
                return state
            lines = [
                f"I found **{len(candidates)} low-priority email(s)** (Promotions/Social) that can be safely archived:"
            ]
            for c in candidates[:5]:
                lines.append(f"- **{c['subject']}** ({c['category']})")
            lines.append("\nApprove the suggested action below to archive the top item, or manage them in Smart Inbox.")
            state["response_text"] = "\n".join(lines)

        else:
            matches = res.get("matches", [])
            if not matches:
                state["response_text"] = (
                    f"I searched your inbox{f' for \"{state['search_query']}\"' if state['search_query'] else ''} "
                    "and didn't find any matching emails."
                )
                return state
            lines = [f"I found **{len(matches)} matching email(s)**:"]
            for m in matches[:6]:
                lines.append(
                    f"- **{m['subject']}** — {m['sender_name'] or m['sender_email']} "
                    f"[{m['category']}, Priority {m['priority_score']}/10]"
                )
            state["response_text"] = "\n".join(lines)

        if provider and intent in {"summarize_unread", "search_emails"}:
            try:
                polished = provider.generate_text(
                    SYSTEM_SECURITY_PREAMBLE,
                    (
                        f"User question: {state['user_message']}\n"
                        f"Verified tool data:\n{state['response_text']}\n"
                        "Rewrite this clearly and concisely in markdown using ONLY the facts above."
                    ),
                )
                if polished:
                    state["response_text"] = polished
            except Exception:
                pass

        return state
