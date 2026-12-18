import secrets
from datetime import timedelta

import jwt
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select

from app.adapters.email import get_email
from app.config import get_settings
from app.db import utcnow
from app.deps import DB, CurrentUser
from app.email_templates import code_email, reset_email
from app.features.auth.schemas import (
    CodeStartIn,
    CodeVerifyIn,
    EmailCodeIn,
    ForgotIn,
    LoginIn,
    MfaResendIn,
    MfaVerifyIn,
    OnboardingIn,
    PasswordChangeIn,
    ProfileIn,
    ResetIn,
    SignupIn,
    SummaryOut,
    TokenOut,
    UserOut,
)
from app.features.catalogue.schemas import contains_room_number
from app.models.commerce import Order
from app.models.identity import ADMIN_ROLES, Campus, Department, EmailCode, Location, User, UserPermission
from app.models.social import Conversation, Message, Notification
from app.ratelimit import rate_limit
from app.security import (
    create_token,
    decode_local_token,
    hash_code,
    hash_password,
    verify_password,
)

router = APIRouter(tags=["auth"])


def user_out(db: DB, user: User) -> UserOut:
    perms = list(db.scalars(select(UserPermission.permission).where(UserPermission.user_id == user.id)))
    out = UserOut.model_validate(user)
    out.permissions = perms
    out.has_password = bool(user.password_hash)
    return out


@router.post(
    "/auth/signup",
    response_model=TokenOut,
    status_code=201,
    dependencies=[Depends(rate_limit("signup", 10, 3600))],
)
def signup(body: SignupIn, db: DB) -> TokenOut:
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "An account with this email already exists.")
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, phone=body.phone)
    db.add(user)
    db.commit()
    _send_code(db, user)
    return TokenOut(token=create_token(str(user.id), role=user.role))


@router.post("/auth/login", response_model=TokenOut, dependencies=[Depends(rate_limit("login", 10, 300))])
def login(body: LoginIn, db: DB) -> TokenOut:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash) or user.deleted_at is not None:
        raise HTTPException(401, "Email or password is incorrect.")
    if user.status != "active":
        raise HTTPException(403, "This account is not active.")
    if user.role in ADMIN_ROLES:
        # Admins never get a full session from a password alone: a 6-digit code goes to their email as the second step.
        code = _send_code(db, user)
        return TokenOut(
            mfa_required=True, mfa_enrolled=True, mfa_token=create_token(str(user.id), purpose="mfa", minutes=10), dev_code=_exposed(code)
        )
    return TokenOut(token=create_token(str(user.id), role=user.role))


def _exposed(code: str | None) -> str | None:
    """TEST ONLY: lets the full flow run without a real mailbox. Never enabled in production."""
    settings = get_settings()
    return code if code and settings.expose_dev_codes and not settings.is_production else None


def _check_code(db: DB, user: User, code: str) -> None:
    """Checks the newest emailed code: 10 minutes, 5 tries, one use. Raises with a plain message when it fails."""
    row = db.scalar(select(EmailCode).where(EmailCode.user_id == user.id, EmailCode.used.is_(False)).order_by(EmailCode.id.desc()).limit(1))
    if row is None or row.expires_at < utcnow() or row.attempts >= 5:
        raise HTTPException(400, "That code has expired. Request a new one.")
    row.attempts += 1
    if row.code_hash != hash_code(code):
        db.commit()
        raise HTTPException(400, "That code is not correct.")
    row.used = True
    user.email_verified = True  # the code proves they own the mailbox


def _mfa_user(db: DB, mfa_token: str) -> User:
    try:
        claims = decode_local_token(mfa_token)
    except jwt.PyJWTError:
        raise HTTPException(401, "Your sign-in expired. Start again.") from None
    if claims.get("purpose") != "mfa":
        raise HTTPException(401, "Your sign-in expired. Start again.")
    user = db.get(User, int(claims["sub"]))
    if user is None or user.role not in ADMIN_ROLES:
        raise HTTPException(401, "Your sign-in expired. Start again.")
    return user


@router.post("/auth/mfa/resend", dependencies=[Depends(rate_limit("mfa-resend", 5, 900))])
def mfa_resend(body: MfaResendIn, db: DB) -> dict[str, str | None]:
    """Emails the admin a fresh sign-in code. The earlier code stops working."""
    user = _mfa_user(db, body.mfa_token)
    return {"status": "sent", "dev_code": _exposed(_send_code(db, user))}


@router.post("/auth/mfa/verify", response_model=TokenOut, dependencies=[Depends(rate_limit("mfa", 10, 300))])
def mfa_verify(body: MfaVerifyIn, db: DB) -> TokenOut:
    user = _mfa_user(db, body.mfa_token)
    _check_code(db, user, body.code)
    user.mfa_enabled = True
    db.commit()
    return TokenOut(token=create_token(str(user.id), role=user.role, aal=2, minutes=60 * 8))


def _send_code(db: DB, user: User) -> str:
    """Emails a fresh 6-digit code (Brevo in production). Older unused codes stop working."""
    for old in db.scalars(select(EmailCode).where(EmailCode.user_id == user.id, EmailCode.used.is_(False))):
        old.used = True
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(EmailCode(user_id=user.id, email=user.email, code_hash=hash_code(code), expires_at=utcnow() + timedelta(minutes=10)))
    db.commit()
    message = code_email(code)
    get_email().send(user.email, message.subject, message.text, message.html)
    return code


@router.post("/auth/code/start", dependencies=[Depends(rate_limit("code-start", 10, 3600))])
def code_start(body: CodeStartIn, db: DB) -> dict[str, str | None]:
    """Quick account for buyers: email a 6-digit code, no password. Creates the account when the email is new."""
    email = body.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        if not body.full_name:
            raise HTTPException(422, "Enter your name to create your account.")
        if not body.phone:
            raise HTTPException(422, "Enter your phone number to create your account.")
        user = User(email=email, full_name=body.full_name, phone=body.phone)
        db.add(user)
        db.commit()
    code = None
    # Admins always sign in with a password and then an emailed code; inactive accounts get nothing.
    if user.deleted_at is None and user.status == "active" and user.role not in ADMIN_ROLES:
        code = _send_code(db, user)
    return {"status": "sent", "dev_code": _exposed(code)}


@router.post("/auth/code/verify", response_model=TokenOut, dependencies=[Depends(rate_limit("code-verify", 10, 300))])
def code_verify(body: CodeVerifyIn, db: DB) -> TokenOut:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or user.deleted_at is not None or user.role in ADMIN_ROLES:
        raise HTTPException(400, "That code is not correct.")
    if user.status != "active":
        raise HTTPException(403, "This account is not active.")
    _check_code(db, user, body.code)
    db.commit()
    return TokenOut(token=create_token(str(user.id), role=user.role))


@router.post("/auth/email/send", dependencies=[Depends(rate_limit("email-code", 5, 3600))])
def email_send(user: CurrentUser, db: DB) -> dict[str, str | None]:
    if user.email_verified:
        raise HTTPException(409, "Your email address is already confirmed.")
    code = _send_code(db, user)
    settings = get_settings()
    # TEST ONLY: lets the full flow run without a real mailbox. Never enabled in production.
    exposed = code if settings.expose_dev_codes and not settings.is_production else None
    return {"status": "sent", "dev_code": exposed}


@router.post("/auth/email/verify", dependencies=[Depends(rate_limit("email-verify", 10, 3600))])
def email_verify(body: EmailCodeIn, user: CurrentUser, db: DB) -> dict[str, bool]:
    row = db.scalar(select(EmailCode).where(EmailCode.user_id == user.id, EmailCode.used.is_(False)).order_by(EmailCode.id.desc()).limit(1))
    if row is None or row.expires_at < utcnow() or row.attempts >= 5:
        raise HTTPException(400, "That code has expired. Request a new one.")
    row.attempts += 1
    if row.code_hash != hash_code(body.code):
        db.commit()
        raise HTTPException(400, "That code is not correct.")
    row.used = True
    user.email_verified = True
    db.commit()
    return {"email_verified": True}


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser, db: DB) -> UserOut:
    return user_out(db, user)


@router.get("/me/summary", response_model=SummaryOut)
def my_summary(user: CurrentUser, db: DB) -> SummaryOut:
    """Small counts for the signed-in home strip."""
    active = ("paid", "accepted", "preparing", "ready", "delivered", "disputed")
    orders = db.scalar(select(func.count()).select_from(Order).where(Order.buyer_id == user.id, Order.status.in_(active))) or 0
    convos = select(Conversation.id).where(or_(Conversation.buyer_id == user.id, Conversation.seller_user_id == user.id))
    messages = (
        db.scalar(
            select(func.count())
            .select_from(Message)
            .where(Message.conversation_id.in_(convos), Message.sender_id != user.id, Message.read_at.is_(None))
        )
        or 0
    )
    notes = (
        db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None)))
        or 0
    )
    return SummaryOut(active_orders=orders, unread_messages=messages, unread_notifications=notes)


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileIn, user: CurrentUser, db: DB) -> UserOut:
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    return user_out(db, user)


@router.post("/me/onboarding", response_model=UserOut)
def onboarding(body: OnboardingIn, user: CurrentUser, db: DB) -> UserOut:
    campus = db.get(Campus, body.campus_id)
    if campus is None or not campus.enabled:
        raise HTTPException(422, "That campus is not available yet.")
    if not body.stay_type:
        raise HTTPException(422, "Choose your hall, or Staying off campus.")
    other = " ".join(body.location_other.split())
    if body.location_id is not None:
        location = db.get(Location, body.location_id)
        if location is None or location.campus_id != campus.id:
            raise HTTPException(422, "That location does not belong to the campus.")
        wanted = {"hostel": "hall", "off_campus": "district"}.get(body.stay_type or "")
        if wanted and location.kind != wanted:
            raise HTTPException(422, "Choose a hall from the list." if wanted == "hall" else "Choose a neighbourhood from the list.")
        other = ""  # a listed place wins over typed text
    elif body.stay_type and len(other) < 2:
        raise HTTPException(422, "Choose where you stay, or type it in.")
    if other and contains_room_number(other):
        raise HTTPException(422, "Do not include a room number. Name the hall or neighbourhood only.")
    faculty_other = " ".join(body.faculty_other.split())
    if body.faculty_id is not None:
        faculty = db.get(Location, body.faculty_id)
        if faculty is None or faculty.campus_id != campus.id or faculty.kind != "faculty":
            raise HTTPException(422, "Choose a faculty from the list.")
        faculty_other = ""  # a listed faculty wins over typed text
    elif len(faculty_other) < 2:
        raise HTTPException(422, "Choose your faculty, or choose Others and type it.")
    # Department is optional. A listed one must belong to the listed faculty chosen; otherwise it can be typed.
    department_other = " ".join(body.department_other.split())
    department_id = body.department_id
    if department_id is not None:
        department = db.get(Department, department_id)
        if department is None or body.faculty_id is None or department.faculty_id != body.faculty_id:
            raise HTTPException(422, "Choose a department of your faculty.")
        department_other = ""  # a listed department wins over typed text
    elif department_other and len(department_other) < 2:
        raise HTTPException(422, "Type the name of your department.")
    user.campus_id, user.location_id, user.interests, user.onboarded = campus.id, body.location_id, body.interests, True
    user.faculty_id = body.faculty_id
    user.faculty_other = faculty_other
    user.department_id, user.department_other = department_id, department_other
    user.stay_type = body.stay_type
    user.location_other = other
    db.commit()
    return user_out(db, user)


@router.post("/me/password", status_code=204)
def change_password(body: PasswordChangeIn, user: CurrentUser, db: DB) -> None:
    if user.password_hash and not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Your current password is not correct.")
    user.password_hash = hash_password(body.new_password)
    db.commit()


@router.delete("/me", status_code=204)
def delete_me(user: CurrentUser, db: DB) -> None:
    from app.features.auth.deletion import open_obligations

    blockers = open_obligations(db, user)
    if blockers:
        raise HTTPException(409, f"You cannot delete your account while you have {blockers}.")
    user.deleted_at = utcnow()
    user.email = f"deleted-{user.id}@deleted.invalid"
    user.phone = None
    user.full_name = "Deleted user"
    user.password_hash = None
    db.commit()


def _reset_fingerprint(user: User) -> str:
    # Changes whenever the password changes, so a reset link works exactly once.
    return hash_code(user.password_hash or "")[:16]


def password_link(user: User, minutes: int, invite: bool = False) -> tuple[str, str]:
    """A one-use link to /reset-password that lets the account holder choose a password. Returns (link, token)."""
    token = create_token(str(user.id), purpose="reset", minutes=minutes) + "." + _reset_fingerprint(user)
    link = f"{get_settings().web_url.rstrip('/')}/reset-password?token={token}" + ("&invite=1" if invite else "")
    return link, token


@router.post("/auth/forgot", dependencies=[Depends(rate_limit("forgot", 5, 3600))])
def forgot_password(body: ForgotIn, db: DB) -> dict[str, str | None]:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    link_token = None
    if user is not None and user.deleted_at is None:
        link, link_token = password_link(user, 30)
        message = reset_email(link)
        get_email().send(user.email, message.subject, message.text, message.html)
    settings = get_settings()
    # Same response whether or not the email exists, so accounts cannot be probed.
    exposed = link_token if settings.expose_dev_codes and not settings.is_production else None
    return {"status": "sent", "dev_token": exposed}


@router.post("/auth/reset", status_code=204, dependencies=[Depends(rate_limit("reset", 10, 3600))])
def reset_password(body: ResetIn, db: DB) -> None:
    jwt_part, _, fingerprint = body.token.rpartition(".")
    try:
        claims = decode_local_token(jwt_part)
    except jwt.PyJWTError:
        raise HTTPException(400, "This reset link is invalid or has expired.") from None
    user = db.get(User, int(claims["sub"])) if claims.get("purpose") == "reset" else None
    if user is None or user.deleted_at is not None or fingerprint != _reset_fingerprint(user):
        raise HTTPException(400, "This reset link is invalid or has expired.")
    user.password_hash = hash_password(body.new_password)
    db.commit()
