import logging
from apscheduler.schedulers.background import BackgroundScheduler

from app.agent.hybrid_agent import run_automatic_pipeline_for_email
from app.core.database import db_session_scope
from app.models.db_models import ConnectedAccount, Profile
from app.services.gmail_service import sync_gmail_for_user

logger = logging.getLogger("mailmind.sync")
scheduler = BackgroundScheduler(timezone="UTC")


def background_sync_job() -> None:
    """Periodically sync active Gmail accounts and run Automatic AI Agent on new arrivals."""
    try:
        with db_session_scope() as db:
            accounts = (
                db.query(ConnectedAccount)
                .filter(ConnectedAccount.is_active == True)  # noqa: E712
                .all()
            )
            for account in accounts:
                user = db.query(Profile).filter(Profile.id == account.user_id).first()
                if not user:
                    continue
                try:
                    result = sync_gmail_for_user(db, user, account, max_results=15)
                    for email_obj in result.get("new_emails", []):
                        run_automatic_pipeline_for_email(db, user, email_obj)
                except Exception as exc:
                    logger.warning(
                        "Background sync skipped for user %s: %s",
                        account.user_id,
                        type(exc).__name__,
                    )
    except Exception as exc:
        logger.warning("Background sync cycle error: %s", type(exc).__name__)


def start_background_scheduler() -> None:
    if not scheduler.running:
        scheduler.add_job(
            background_sync_job,
            "interval",
            minutes=5,
            id="gmail_auto_sync",
            replace_existing=True,
        )
        scheduler.start()
        logger.info("Background email sync scheduler started (every 5 minutes).")


def stop_background_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
