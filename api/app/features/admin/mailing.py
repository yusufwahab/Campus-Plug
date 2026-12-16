"""Admin bulk email: pick who, pick or write a message, preview, test, send, then watch it go out."""

from datetime import timedelta
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select

from app.adapters.email import bulk_email_ready, get_bulk_email
from app.audit import log_admin_action
from app.bulk_email import SEGMENTS, TEMPLATES, render_campaign, resolve_audience, sent_in_last_day
from app.db import utcnow
from app.deps import DB, AdminUser
from app.models.identity import User
from app.models.system import EmailCampaign, EmailRecipient
from app.settings_store import get_setting

router = APIRouter(prefix="/admin/email", tags=["admin"])

NOT_READY = "Bulk email is not set up yet: set BULK_EMAIL_FROM on the API (the address campaigns are sent from) and try again."


class TemplateOut(BaseModel):
    key: str
    category: str
    label: str
    audience: str
    subject: str
    heading: str
    body: str
    cta_label: str
    cta_url: str


class SegmentOut(BaseModel):
    key: str
    label: str
    hint: str


class MailingInfo(BaseModel):
    templates: list[TemplateOut]
    segments: list[SegmentOut]
    ready: bool
    daily_limit: int
    sent_today: int


class AudienceIn(BaseModel):
    segment: str = "none"
    faculty_id: int | None = None
    location_id: int | None = None
    addresses: str = Field(default="", max_length=400_000)


class Person(BaseModel):
    email: str
    name: str


class AudienceOut(BaseModel):
    total: int
    from_segment: int
    from_list: int
    typed_already_users: int
    skipped_suppressed: int
    skipped_opted_out: int
    duplicates: int
    invalid: list[str]
    invalid_total: int
    sample: list[Person]


class ContentIn(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    heading: str = Field(default="", max_length=200)
    body: str = Field(min_length=5, max_length=8000)
    cta_label: str = Field(default="", max_length=60)
    cta_url: str = Field(default="", max_length=500)

    @field_validator("cta_url")
    @classmethod
    def _link(cls, v: str) -> str:
        v = v.strip()
        if v and not (v.startswith("/") or v.startswith(("https://", "http://"))):
            raise ValueError("The button link must start with / or https://")
        return v


class RenderedOut(BaseModel):
    subject: str
    html: str
    text: str


class CampaignIn(ContentIn, AudienceIn):
    template_key: str = Field(default="", max_length=40)
    confirm_count: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=300)


class CampaignRow(BaseModel):
    id: int
    subject: str
    status: str
    template_key: str
    audience: dict[str, Any]
    reason: str
    created_by: str
    created_at: str
    finished_at: str | None
    total: int
    queued: int
    sent: int
    failed: int
    skipped: int


class RecipientRow(BaseModel):
    email: str
    name: str
    status: str
    error: str
    sent_at: str | None


class CampaignDetail(CampaignRow):
    heading: str
    body: str
    cta_label: str
    cta_url: str
    recipients: list[RecipientRow]


def _audience(db: DB, body: AudienceIn):
    if body.segment not in SEGMENTS:
        raise HTTPException(422, "Choose who this goes to.")
    try:
        return resolve_audience(db, body.segment, body.faculty_id, body.location_id, body.addresses)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


def _counts(db: DB, campaign_ids: list[int]) -> dict[int, dict[str, int]]:
    out: dict[int, dict[str, int]] = {i: {} for i in campaign_ids}
    if campaign_ids:
        rows = db.execute(
            select(EmailRecipient.campaign_id, EmailRecipient.status, func.count())
            .where(EmailRecipient.campaign_id.in_(campaign_ids))
            .group_by(EmailRecipient.campaign_id, EmailRecipient.status)
        )
        for cid, status, n in rows:
            out[cid][status] = n
    return out


def _row(db: DB, c: EmailCampaign, counts: dict[str, int]) -> dict[str, Any]:
    author = db.get(User, c.created_by_id)
    return {
        "id": c.id,
        "subject": c.subject,
        "status": c.status,
        "template_key": c.template_key,
        "audience": c.audience or {},
        "reason": c.reason,
        "created_by": author.full_name if author else "",
        "created_at": c.created_at.isoformat(),
        "finished_at": c.finished_at.isoformat() if c.finished_at else None,
        "total": sum(counts.values()),
        "queued": counts.get("queued", 0),
        "sent": counts.get("sent", 0),
        "failed": counts.get("failed", 0),
        "skipped": counts.get("skipped", 0),
    }


@router.get("/info", response_model=MailingInfo)
def info(admin: AdminUser, db: DB) -> MailingInfo:
    return MailingInfo(
        templates=[TemplateOut(**t) for t in TEMPLATES],
        segments=[SegmentOut(key=k, **v) for k, v in SEGMENTS.items()],
        ready=bulk_email_ready(),
        daily_limit=int(get_setting(db, "bulk_email_daily_limit")),
        sent_today=sent_in_last_day(db),
    )


@router.post("/audience", response_model=AudienceOut)
def preview_audience(body: AudienceIn, admin: AdminUser, db: DB) -> AudienceOut:
    a = _audience(db, body)
    return AudienceOut(
        total=len(a.recipients),
        from_segment=a.from_segment,
        from_list=a.from_list,
        typed_already_users=a.typed_already_users,
        skipped_suppressed=a.skipped_suppressed,
        skipped_opted_out=a.skipped_opted_out,
        duplicates=a.duplicates,
        invalid=a.invalid,
        invalid_total=a.invalid_total,
        sample=[Person(email=r.email, name=r.name) for r in a.recipients[:8]],
    )


@router.post("/render", response_model=RenderedOut)
def render(body: ContentIn, admin: AdminUser) -> RenderedOut:
    msg = render_campaign(body.subject, body.heading, body.body, body.cta_label, body.cta_url, name=admin.full_name, preview=True)
    return RenderedOut(subject=msg.subject, html=msg.html, text=msg.text)


@router.post("/test", status_code=204)
def send_test(body: ContentIn, admin: AdminUser) -> None:
    """Sends the message to the Admin's own address, through the same sender campaigns use."""
    if not bulk_email_ready():
        raise HTTPException(409, NOT_READY)
    msg = render_campaign(body.subject, body.heading, body.body, body.cta_label, body.cta_url, name=admin.full_name, email=admin.email)
    if not get_bulk_email().send(admin.email, f"[Test] {msg.subject}", msg.text, msg.html):
        raise HTTPException(502, "The email provider did not accept the test message. Check BULK_EMAIL_FROM and your Brevo sender.")


@router.post("/campaigns", response_model=CampaignRow, status_code=201)
def create_campaign(body: CampaignIn, admin: AdminUser, db: DB) -> dict[str, Any]:
    if not bulk_email_ready():
        raise HTTPException(409, NOT_READY)
    a = _audience(db, body)
    if not a.recipients:
        raise HTTPException(422, "Nobody is left to send this to.")
    if len(a.recipients) != body.confirm_count:
        raise HTTPException(
            409, f"The audience changed: it is now {len(a.recipients)} people, not {body.confirm_count}. Review it and confirm again."
        )
    recent = db.scalar(
        select(EmailCampaign.id).where(
            EmailCampaign.created_by_id == admin.id,
            EmailCampaign.subject == body.subject,
            EmailCampaign.body == body.body,
            EmailCampaign.created_at >= utcnow() - timedelta(minutes=5),
        )
    )
    if recent:
        raise HTTPException(409, "You just sent this same message. Wait a few minutes if you really mean to send it again.")
    campaign = EmailCampaign(
        subject=body.subject,
        heading=body.heading,
        body=body.body,
        cta_label=body.cta_label,
        cta_url=body.cta_url,
        template_key=body.template_key,
        audience={
            "segment": body.segment,
            "faculty_id": body.faculty_id,
            "location_id": body.location_id,
            "typed": a.from_list,
            "from_segment": a.from_segment,
        },
        reason=body.reason,
        created_by_id=admin.id,
    )
    db.add(campaign)
    db.flush()
    db.add_all(EmailRecipient(campaign_id=campaign.id, email=r.email, name=r.name[:120], user_id=r.user_id) for r in a.recipients)
    log_admin_action(
        db,
        admin,
        "email.campaign",
        "email_campaign",
        campaign.id,
        reason=body.reason,
        after={"subject": body.subject, "recipients": len(a.recipients)},
    )
    db.commit()
    return _row(db, campaign, {"queued": len(a.recipients)})


@router.get("/campaigns", response_model=list[CampaignRow])
def campaigns(admin: AdminUser, db: DB) -> list[dict[str, Any]]:
    rows = db.scalars(select(EmailCampaign).order_by(EmailCampaign.id.desc()).limit(100)).all()
    counts = _counts(db, [c.id for c in rows])
    return [_row(db, c, counts[c.id]) for c in rows]


@router.get("/campaigns/{campaign_id}", response_model=CampaignDetail)
def campaign(
    campaign_id: int, admin: AdminUser, db: DB, status: str = Query(default="", pattern="^(|queued|sent|failed|skipped)$")
) -> dict[str, Any]:
    c = db.get(EmailCampaign, campaign_id)
    if c is None:
        raise HTTPException(404, "Campaign not found")
    q = select(EmailRecipient).where(EmailRecipient.campaign_id == c.id).order_by(EmailRecipient.id).limit(300)
    if status:
        q = q.where(EmailRecipient.status == status)
    recipients = [
        {"email": r.email, "name": r.name, "status": r.status, "error": r.error, "sent_at": r.sent_at.isoformat() if r.sent_at else None}
        for r in db.scalars(q)
    ]
    return {
        **_row(db, c, _counts(db, [c.id])[c.id]),
        "heading": c.heading,
        "body": c.body,
        "cta_label": c.cta_label,
        "cta_url": c.cta_url,
        "recipients": recipients,
    }


class CancelIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


@router.post("/campaigns/{campaign_id}/cancel", response_model=CampaignRow)
def cancel(campaign_id: int, body: CancelIn, admin: AdminUser, db: DB) -> dict[str, Any]:
    c = db.get(EmailCampaign, campaign_id)
    if c is None:
        raise HTTPException(404, "Campaign not found")
    if c.status != "sending":
        raise HTTPException(409, "This campaign has already finished or been stopped.")
    c.status, c.finished_at = "cancelled", utcnow()
    for r in db.scalars(select(EmailRecipient).where(EmailRecipient.campaign_id == c.id, EmailRecipient.status == "queued")):
        r.status, r.error = "skipped", "Campaign stopped"
    log_admin_action(db, admin, "email.cancel", "email_campaign", c.id, reason=body.reason)
    db.commit()
    return _row(db, c, _counts(db, [c.id])[c.id])
