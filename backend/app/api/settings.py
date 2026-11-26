from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import Profile, UserPreference
from app.models.schemas import PreferencesOut, PreferencesUpdateRequest
from app.services.ai_service import ai_service

router = APIRouter(prefix="/settings", tags=["Settings"])


def _get_or_create_prefs(db: Session, user: Profile) -> UserPreference:
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        settings = get_settings()
        pref = UserPreference(user_id=user.id, ai_provider=settings.AI_PROVIDER)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


def _to_out(p: UserPreference) -> PreferencesOut:
    return PreferencesOut(
        ai_provider=p.ai_provider,
        ai_model=p.ai_model,
        default_reply_tone=p.default_reply_tone,
        sync_interval_minutes=p.sync_interval_minutes,
        auto_sync_enabled=p.auto_sync_enabled,
        notify_high_priority=p.notify_high_priority,
        notify_deadlines=p.notify_deadlines,
        confirm_before_archive=p.confirm_before_archive,
        confirm_before_label=p.confirm_before_label,
        confirm_before_send=True,
    )


@router.get("", response_model=PreferencesOut)
def get_settings_endpoint(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _to_out(_get_or_create_prefs(db, user))


@router.patch("", response_model=PreferencesOut)
def update_settings_endpoint(
    req: PreferencesUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = _get_or_create_prefs(db, user)
    if req.ai_provider is not None:
        pref.ai_provider = req.ai_provider
    if req.ai_model is not None:
        pref.ai_model = req.ai_model
    if req.default_reply_tone is not None:
        pref.default_reply_tone = req.default_reply_tone
    if req.sync_interval_minutes is not None:
        pref.sync_interval_minutes = req.sync_interval_minutes
    if req.auto_sync_enabled is not None:
        pref.auto_sync_enabled = req.auto_sync_enabled
    if req.notify_high_priority is not None:
        pref.notify_high_priority = req.notify_high_priority
    if req.notify_deadlines is not None:
        pref.notify_deadlines = req.notify_deadlines
    if req.confirm_before_archive is not None:
        pref.confirm_before_archive = req.confirm_before_archive
    if req.confirm_before_label is not None:
        pref.confirm_before_label = req.confirm_before_label
    # Security invariant: sending emails ALWAYS requires explicit confirmation
    pref.confirm_before_send = True

    db.commit()
    db.refresh(pref)
    return _to_out(pref)


@router.post("/test-ai")
def test_ai_connection(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = _get_or_create_prefs(db, user)
    return ai_service.test_provider_connection(pref.ai_provider)


@router.post("/test-db")
def test_db_connection(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
        backend_type = "postgresql" if "postgres" in settings.DATABASE_URL else "sqlite"
        return {
            "connected": True,
            "database_type": backend_type,
            "supabase_configured": settings.is_supabase_configured,
            "message": f"Database connection healthy ({backend_type}).",
        }
    except Exception as exc:
        return {"connected": False, "message": str(exc)[:180]}


@router.delete("/account")
def delete_user_account_and_data(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(user)
    db.commit()
    return {"deleted": True, "message": "Account and all associated data have been deleted."}
