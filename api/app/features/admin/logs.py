import csv
import io
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select

from app.adapters.email import get_email
from app.audit import log_admin_action
from app.config import get_settings
from app.deps import DB, AdminUser
from app.email_templates import admin_invite_email
from app.features.auth.router import password_link
from app.models.catalogue import Listing, SearchLog, Shop
from app.models.commerce import LedgerEntry, Order, Payment, Payout
from app.models.identity import ADMIN_ROLES, User, UserPermission
from app.models.system import ActivityLog, WaitlistEntry
from app.models.trust import Report, VerificationSubmission

router = APIRouter(prefix="/admin", tags=["admin"])


class LogRow(BaseModel):
    id: int
    created_at: str
    actor_id: int | None
    action: str
    target_type: str
    target_id: str
    reason: str
    before: Any = None
    after: Any = None


class LogPage(BaseModel):
    items: list[LogRow]
    total: int


@router.get("/activity-log", response_model=LogPage)
def activity_log(
    admin: AdminUser,
    db: DB,
    action: str = "",
    actor_id: int | None = None,
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(25, ge=1, le=100),
) -> LogPage:
    query = select(ActivityLog)
    if action:
        query = query.where(ActivityLog.action.like(f"{action}%"))
    if actor_id:
        query = query.where(ActivityLog.actor_id == actor_id)
    if q:
        like = f"%{q.lower()}%"
        query = query.where(or_(func.lower(ActivityLog.reason).like(like), func.lower(ActivityLog.target_id).like(like)))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(ActivityLog.id.desc()).offset((page - 1) * size).limit(size))
    items = [
        LogRow(
            id=r.id,
            created_at=r.created_at.isoformat(),
            actor_id=r.actor_id,
            action=r.action,
            target_type=r.target_type,
            target_id=r.target_id,
            reason=r.reason,
            before=r.before,
            after=r.after,
        )
        for r in rows
    ]
    return LogPage(items=items, total=total)


class Overview(BaseModel):
    users: int
    sellers: int
    verified_sellers: int
    active_listings: int
    pending_verifications: int
    open_reports: int
    searches_without_results: int


@router.get("/overview", response_model=Overview)
def overview(admin: AdminUser, db: DB) -> Overview:
    def count(model: Any, *where: Any) -> int:
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    return Overview(
        users=count(User, User.deleted_at.is_(None)),
        sellers=count(Shop, Shop.deleted_at.is_(None)),
        verified_sellers=count(Shop, Shop.verification_status == "verified"),
        active_listings=count(Listing, Listing.status == "active", Listing.deleted_at.is_(None)),
        pending_verifications=count(VerificationSubmission, VerificationSubmission.status == "pending"),
        open_reports=count(Report, Report.status == "open"),
        searches_without_results=count(SearchLog, SearchLog.results == 0),
    )


class TeamMember(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    permissions: list[str]


@router.get("/team", response_model=list[TeamMember])
def team(admin: AdminUser, db: DB) -> list[TeamMember]:
    perms: dict[int, list[str]] = {}
    for p in db.scalars(select(UserPermission)):
        perms.setdefault(p.user_id, []).append(p.permission)
    users = db.scalars(
        select(User).where(User.deleted_at.is_(None), or_(User.role.in_(ADMIN_ROLES), User.id.in_(list(perms) or [0]))).order_by(User.id)
    )
    return [TeamMember(id=u.id, email=u.email, full_name=u.full_name, role=u.role, permissions=perms.get(u.id, [])) for u in users]


class AdminInvite(BaseModel):
    email: EmailStr
    reason: str
    full_name: str | None = Field(default=None, max_length=120)  # needed only when the person has no account yet


class AdminAdded(TeamMember):
    invited: bool  # True when they were emailed a link to set their password
    dev_link: str | None = None  # TEST ONLY: the emailed link, when EXPOSE_DEV_CODES is on outside production


INVITE_HOURS = 72


@router.post("/team/admins", response_model=AdminAdded, status_code=201)
def make_admin(body: AdminInvite, admin: AdminUser, db: DB) -> AdminAdded:
    """Makes someone an Admin and emails them.

    - No account yet: one is created (a name is needed) and they get a link to set their password.
    - An account without a password (a quick buyer account): promoted, and they get the same link.
    - An account with a password: promoted, and told to sign in again.
    Admins always sign in with a password and then an emailed code, so everyone ends up with a password.
    """
    email = body.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and user.deleted_at is not None:
        raise HTTPException(409, "That account was deleted. Use a different email.")
    if user is None:
        name = (body.full_name or "").strip()
        if len(name) < 2:
            raise HTTPException(422, "There is no account with that email yet. Enter their name to create one.")
        user = User(email=email, full_name=name, role="buyer", onboarded=True)
        db.add(user)
        db.flush()
    elif user.role in ADMIN_ROLES:
        raise HTTPException(409, "Already an Admin.")
    elif user.status != "active":
        raise HTTPException(409, "That account is not active.")
    log_admin_action(db, admin, "admin.granted", "user", user.id, reason=body.reason, before={"role": user.role}, after={"role": "admin"})
    user.role = "admin"
    db.commit()

    link = token = None
    if not user.password_hash:
        link, token = password_link(user, INVITE_HOURS * 60, invite=True)
    message = admin_invite_email(admin.full_name, link, INVITE_HOURS)
    get_email().send(user.email, message.subject, message.text, message.html)

    settings = get_settings()
    exposed = link if link and settings.expose_dev_codes and not settings.is_production else None
    return AdminAdded(
        id=user.id, email=user.email, full_name=user.full_name, role=user.role, permissions=[], invited=token is not None, dev_link=exposed
    )


class AdminRemoval(BaseModel):
    reason: str


@router.post("/team/admins/{user_id}/remove", response_model=TeamMember)
def remove_admin(user_id: int, body: AdminRemoval, admin: AdminUser, db: DB) -> TeamMember:
    """Takes Admin access away. The account stays; it goes back to seller if it has a shop, otherwise buyer.

    Access ends at once: every request re-reads the role from the database, so their current session loses the admin console.
    """
    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None or user.role not in ADMIN_ROLES:
        raise HTTPException(404, "That person is not an Admin.")
    if user.id == admin.id:
        raise HTTPException(422, "You cannot remove yourself. Ask another Admin to do it.")
    others = db.scalar(
        select(func.count()).select_from(User).where(User.role.in_(ADMIN_ROLES), User.deleted_at.is_(None), User.id != user.id)
    )
    if not others:
        raise HTTPException(409, "There must always be at least one Admin.")
    new_role = "seller" if db.scalar(select(Shop.id).where(Shop.user_id == user.id)) else "buyer"
    log_admin_action(db, admin, "admin.removed", "user", user.id, reason=body.reason, before={"role": user.role}, after={"role": new_role})
    user.role = new_role
    db.commit()
    perms = list(db.scalars(select(UserPermission.permission).where(UserPermission.user_id == user.id)))
    return TeamMember(id=user.id, email=user.email, full_name=user.full_name, role=user.role, permissions=perms)


def _safe(cell: Any) -> Any:
    """Stops spreadsheet formula injection: cells starting with = + - @ are prefixed with a quote."""
    text = "" if cell is None else str(cell)
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


@router.get("/exports/{kind}.csv")
def export_csv(kind: str, admin: AdminUser, db: DB) -> Response:
    headers: list[str]
    rows: list[list[Any]]
    if kind == "users":
        headers = ["id", "email", "name", "role", "status", "email_verified", "created_at"]
        rows = [
            [u.id, u.email, u.full_name, u.role, u.status, u.email_verified, u.created_at]
            for u in db.scalars(select(User).where(User.deleted_at.is_(None)))
        ]
    elif kind == "sellers":
        headers = ["shop_id", "name", "verification", "trust_level", "confirmed_deals", "rating_count"]
        rows = [
            [s.public_id, s.name, s.verification_status, s.trust_level, s.confirmed_deals, s.rating_count] for s in db.scalars(select(Shop))
        ]
    elif kind == "listings":
        headers = ["listing_id", "title", "type", "status", "price_kobo", "views", "created_at"]
        rows = [[x.public_id, x.title, x.type, x.status, x.price_kobo, x.views, x.created_at] for x in db.scalars(select(Listing))]
    elif kind == "searches":
        headers = ["query", "results", "created_at"]
        rows = [[x.query, x.results, x.created_at] for x in db.scalars(select(SearchLog))]
    elif kind == "activity-log":
        headers = ["id", "created_at", "actor_id", "action", "target_type", "target_id", "reason"]
        rows = [[x.id, x.created_at, x.actor_id, x.action, x.target_type, x.target_id, x.reason] for x in db.scalars(select(ActivityLog))]
    elif kind == "waitlist":
        headers = ["name", "email", "phone", "source", "created_at"]
        rows = [
            [w.name, w.email, w.phone, w.source, w.created_at] for w in db.scalars(select(WaitlistEntry).order_by(WaitlistEntry.created_at))
        ]
    elif kind == "orders":
        headers = [
            "order_id", "status", "protected", "item_paid_kobo", "delivery_fee_kobo", "buyer_total_kobo",
            "commission_bps", "commission_kobo", "seller_amount_kobo", "provider_fee_kobo", "created_at", "paid_at",
        ]  # fmt: skip
        rows = [
            [
                o.public_id, o.status, o.protected, o.item_paid_kobo, o.delivery_fee_kobo, o.buyer_total_kobo,
                o.commission_bps, o.commission_kobo, o.seller_amount_kobo, o.provider_fee_kobo, o.created_at, o.paid_at,
            ]
            for o in db.scalars(select(Order).order_by(Order.id))
        ]  # fmt: skip
    elif kind == "payments":
        headers = ["reference", "order_id", "provider", "status", "amount_kobo", "fee_kobo", "created_at", "paid_at"]
        rows = [
            [p.reference, p.order_id, p.provider, p.status, p.amount_kobo, p.fee_kobo, p.created_at, p.paid_at]
            for p in db.scalars(select(Payment).order_by(Payment.id))
        ]
    elif kind == "payouts":
        headers = ["payout_id", "order_id", "shop_id", "amount_kobo", "status", "hold_reason", "created_at", "paid_at"]
        rows = [
            [x.id, x.order_id, x.shop_id, x.amount_kobo, x.status, x.hold_reason, x.created_at, x.paid_at]
            for x in db.scalars(select(Payout).order_by(Payout.id))
        ]
    elif kind == "ledger":
        headers = ["entry_id", "group_id", "order_id", "kind", "account", "amount_kobo", "ref", "created_at"]
        rows = [
            [e.id, e.group_id, e.order_id, e.kind, e.account, e.amount_kobo, e.ref, e.created_at]
            for e in db.scalars(select(LedgerEntry).order_by(LedgerEntry.id))
        ]
    else:
        raise HTTPException(404, "Unknown export")
    log_admin_action(db, admin, "export.csv", "export", kind, reason=f"Exported {len(rows)} rows")
    db.commit()
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(headers)
    writer.writerows([[_safe(c) for c in row] for row in rows])
    return Response(out.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{kind}.csv"'})
