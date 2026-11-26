import logging
from typing import Optional
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_oauth_state,
    get_current_user,
    verify_oauth_state,
)
from app.models.db_models import ConnectedAccount, Profile, UserPreference
from app.models.schemas import (
    AuthSessionOut,
    GmailStatusOut,
    ProfileOut,
    SystemConfigStatusOut,
)
from app.services.demo_seed import seed_demo_workspace
from app.services.gmail_service import (
    build_google_auth_url,
    exchange_code_for_tokens,
    fetch_google_userinfo,
    save_connected_account,
)

logger = logging.getLogger("mailmind.auth")
router = APIRouter(prefix="/auth", tags=["Authentication"])


def _build_gmail_status(db: Session, user: Profile) -> GmailStatusOut:
    settings = get_settings()
    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.provider == "google")
        .first()
    )
    if account and account.is_active:
        return GmailStatusOut(
            connected=True,
            email=account.email,
            scopes=account.scopes.split() if account.scopes else [],
            last_synced_at=account.last_synced_at,
            oauth_configured=settings.is_google_configured,
            mode="live",
        )
    return GmailStatusOut(
        connected=False,
        email=None,
        scopes=[],
        last_synced_at=None,
        oauth_configured=settings.is_google_configured,
        mode="demo" if user.is_demo_user else "disconnected",
    )


def _profile_out(user: Profile) -> ProfileOut:
    return ProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        avatar_url=user.avatar_url or "",
        timezone=user.timezone,
        is_demo_user=user.is_demo_user,
    )


@router.get("/config-status", response_model=SystemConfigStatusOut)
def get_config_status():
    settings = get_settings()
    return SystemConfigStatusOut(
        google_oauth_configured=settings.is_google_configured,
        ai_provider=settings.AI_PROVIDER,
        ai_configured=settings.is_ai_configured(),
        supabase_configured=settings.is_supabase_configured,
        demo_mode_enabled=settings.DEMO_MODE_ENABLED,
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
    )


@router.post("/demo-login", response_model=AuthSessionOut)
def demo_login(response: Response, db: Session = Depends(get_db)):
    settings = get_settings()
    if not settings.DEMO_MODE_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo mode is disabled.",
        )

    demo_email = "demo@mailmind.ai"
    user = db.query(Profile).filter(Profile.email == demo_email).first()
    if not user:
        user = Profile(
            email=demo_email,
            full_name="Alex Rivera (Demo)",
            avatar_url="",
            timezone="UTC",
            is_demo_user=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        db.add(UserPreference(user_id=user.id, ai_provider=settings.AI_PROVIDER))
        db.commit()

    seed_demo_workspace(db, user)
    token = create_access_token(user.id, user.email, is_demo=True)
    response.set_cookie(
        key="mailmind_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
    )
    return AuthSessionOut(
        access_token=token,
        user=_profile_out(user),
        gmail_status=_build_gmail_status(db, user),
    )


@router.get("/google/login")
def google_login(
    mode: str = Query(default="login"),
    user_id: Optional[str] = Query(default=None),
):
    settings = get_settings()
    if not settings.is_google_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Google OAuth credentials are not configured. "
                "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
            ),
        )
    state = create_oauth_state(user_id=user_id, mode=mode)
    auth_url = build_google_auth_url(state)
    return {"auth_url": auth_url, "mode": "live"}


@router.get("/google/callback")
async def google_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    frontend_cb = f"{settings.FRONTEND_URL.rstrip('/')}/auth/callback"

    if error:
        return RedirectResponse(f"{frontend_cb}?{urlencode({'error': error})}")

    if not code or not state:
        return RedirectResponse(f"{frontend_cb}?{urlencode({'error': 'missing_code_or_state'})}")

    state_payload = verify_oauth_state(state)
    try:
        token_data = await exchange_code_for_tokens(code)
        userinfo = await fetch_google_userinfo(token_data["access_token"])
    except Exception as exc:
        logger.error("OAuth callback error: %s", type(exc).__name__)
        return RedirectResponse(f"{frontend_cb}?{urlencode({'error': 'oauth_exchange_failed'})}")

    google_email = userinfo.get("email")
    if not google_email:
        return RedirectResponse(f"{frontend_cb}?{urlencode({'error': 'email_not_returned'})}")

    target_uid = state_payload.get("uid")
    user = None
    if target_uid:
        user = db.query(Profile).filter(Profile.id == target_uid).first()
    if not user:
        user = db.query(Profile).filter(Profile.email == google_email).first()

    if not user:
        user = Profile(
            email=google_email,
            full_name=userinfo.get("name", google_email.split("@")[0]),
            avatar_url=userinfo.get("picture", ""),
            timezone="UTC",
            is_demo_user=False,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        user.full_name = userinfo.get("name", user.full_name)
        user.avatar_url = userinfo.get("picture", user.avatar_url)
        user.is_demo_user = False
        db.commit()

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        db.add(UserPreference(user_id=user.id, ai_provider=settings.AI_PROVIDER))
        db.commit()

    save_connected_account(db, user, token_data, userinfo)
    jwt_token = create_access_token(user.id, user.email, is_demo=False)

    redirect = RedirectResponse(f"{frontend_cb}?{urlencode({'token': jwt_token})}")
    redirect.set_cookie(
        key="mailmind_token",
        value=jwt_token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
    )
    return redirect


@router.get("/me", response_model=AuthSessionOut)
def get_me(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    token = create_access_token(user.id, user.email, is_demo=user.is_demo_user)
    return AuthSessionOut(
        access_token=token,
        user=_profile_out(user),
        gmail_status=_build_gmail_status(db, user),
    )


@router.post("/google/disconnect", response_model=GmailStatusOut)
def disconnect_gmail(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    account = (
        db.query(ConnectedAccount)
        .filter(ConnectedAccount.user_id == user.id, ConnectedAccount.provider == "google")
        .first()
    )
    if account:
        db.delete(account)
        db.commit()
    return _build_gmail_status(db, user)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("mailmind_token")
    return {"status": "logged_out"}
