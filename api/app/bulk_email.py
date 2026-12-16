"""Bulk email: who a message goes to, the ready-made templates, and how a campaign email is built.

Nothing here sends anything. The admin pages call these helpers to preview and create a campaign, and the scheduled job
(app/jobs/email_campaigns.py) does the sending in small batches.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from html import escape

import jwt
from email_validator import EmailNotValidError, validate_email
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.email_templates import FOREST, MUTED, Message, _button, _heading, _layout, absolute
from app.models.catalogue import Listing, Shop
from app.models.identity import ADMIN_ROLES, User
from app.models.system import EmailSuppression, WaitlistEntry
from app.security import create_token, decode_local_token

MAX_RECIPIENTS = 5_000
MAX_LIST_CHARS = 400_000

SEGMENTS: dict[str, dict[str, str]] = {
    "none": {"label": "Only the addresses I add", "hint": "Nobody from the platform; just the typed or uploaded list."},
    "everyone": {"label": "Everyone on the platform", "hint": "Every active buyer and seller."},
    "buyers": {"label": "Buyers", "hint": "People with an account who have not opened a shop."},
    "sellers": {"label": "Sellers", "hint": "Everyone who has opened a shop."},
    "verified_sellers": {"label": "Verified sellers", "hint": "Sellers whose identity has been approved."},
    "unverified_sellers": {"label": "Sellers not yet verified", "hint": "Good for a reminder to get verified."},
    "sellers_no_listings": {"label": "Sellers with no listings", "hint": "Opened a shop but never posted anything."},
    "unconfirmed": {"label": "Email not confirmed", "hint": "Signed up but never confirmed the email address."},
    "waitlist": {"label": "The waitlist", "hint": "People who joined before launch and asked to hear from us."},
}

# Ready-made messages. {{first_name}} becomes the person's first name ("there" when we do not know it).
TEMPLATES: list[dict[str, str]] = [
    {
        "key": "invite_buy",
        "category": "Invite",
        "label": "Invite someone to join (buyer)",
        "audience": "none",
        "subject": "Your campus market is here, {{first_name}}",
        "heading": "Buy and sell with students you can trust",
        "body": "Kampus Trade is a marketplace made for UNILAG students. Find what you need from people on your own campus, and pay safely: your money is held until the item is in your hands.\n\nIt takes a minute to join, and you only need your email address.",
        "cta_label": "Join Kampus Trade",
        "cta_url": "/login",
    },
    {
        "key": "invite_sell",
        "category": "Invite",
        "label": "Invite someone to start selling",
        "audience": "none",
        "subject": "Turn what you have into cash, {{first_name}}",
        "heading": "Sell to your campus in minutes",
        "body": "Got books, clothes, gadgets or a skill other students need? Open a free shop on Kampus Trade, post your first listing, and let students on your campus find you.\n\nYou are paid safely once the buyer confirms their order.",
        "cta_label": "Open my shop",
        "cta_url": "/seller/start",
    },
    {
        "key": "launch",
        "category": "Announcement",
        "label": "We have launched",
        "audience": "waitlist",
        "subject": "Kampus Trade is live, {{first_name}}",
        "heading": "We are open",
        "body": "You asked to hear from us first, so here it is: Kampus Trade is now live.\n\nBrowse what students are selling, or open your own shop and post your first listing today. Thank you for being early.",
        "cta_label": "Come and look around",
        "cta_url": "/",
    },
    {
        "key": "new_feature",
        "category": "Announcement",
        "label": "A new feature",
        "audience": "everyone",
        "subject": "New on Kampus Trade",
        "heading": "Something new for you",
        "body": "Hi {{first_name}},\n\nWe have added something we think you will like. Write one or two sentences here about what it is and why it helps.\n\nTell us what you think by replying to this email.",
        "cta_label": "See what is new",
        "cta_url": "/",
    },
    {
        "key": "get_verified",
        "category": "Sellers",
        "label": "Reminder to get verified",
        "audience": "unverified_sellers",
        "subject": "Get your verified badge, {{first_name}}",
        "heading": "Verified sellers sell more",
        "body": "Buyers trust a verified badge. It shows that a real student stands behind your shop, and it lifts the limit on how many listings you can post.\n\nSending your details takes a few minutes, and we review them quickly.",
        "cta_label": "Get verified",
        "cta_url": "/seller/verification",
    },
    {
        "key": "first_listing",
        "category": "Sellers",
        "label": "Post your first listing",
        "audience": "sellers_no_listings",
        "subject": "Your shop is ready, {{first_name}}",
        "heading": "Your shop is waiting for its first listing",
        "body": "You opened a shop, which is the hard part. Now add a clear photo, an honest price and a short description, and students can start finding you.\n\nListings with good photos get noticed first.",
        "cta_label": "Post a listing",
        "cta_url": "/seller/listings/new",
    },
    {
        "key": "seller_tips",
        "category": "Sellers",
        "label": "Tips for sellers",
        "audience": "sellers",
        "subject": "Four ways to sell faster",
        "heading": "Sell faster on Kampus Trade",
        "body": "Hi {{first_name}}, a few things that work well for sellers on campus:\n\n1. Use bright, clear photos.\n2. Say the condition honestly.\n3. Reply to messages quickly.\n4. Mark an item as sold as soon as it goes.\n\nSmall habits like these build the reviews that bring buyers back.",
        "cta_label": "Go to my shop",
        "cta_url": "/seller",
    },
    {
        "key": "confirm_email",
        "category": "Buyers",
        "label": "Finish setting up your account",
        "audience": "unconfirmed",
        "subject": "Finish setting up, {{first_name}}",
        "heading": "You are almost there",
        "body": "You started creating a Kampus Trade account but did not finish. It takes a minute, and then you can buy and sell with students on your campus.",
        "cta_label": "Finish setting up",
        "cta_url": "/login",
    },
    {
        "key": "we_miss_you",
        "category": "Buyers",
        "label": "We miss you",
        "audience": "buyers",
        "subject": "New things on your campus market",
        "heading": "Come and see what is new",
        "body": "Hi {{first_name}}, new listings are going up every day from students around you. Take a look; you might find just what you need.",
        "cta_label": "Browse listings",
        "cta_url": "/",
    },
    {
        "key": "downtime",
        "category": "Notice",
        "label": "Planned downtime",
        "audience": "everyone",
        "subject": "Kampus Trade will be briefly unavailable",
        "heading": "A short break for maintenance",
        "body": "Hi {{first_name}},\n\nKampus Trade will be unavailable for a short time on [date] from [time] to [time] while we make improvements.\n\nYour orders and money are safe. Everything will be back as normal afterwards.",
        "cta_label": "",
        "cta_url": "",
    },
    {
        "key": "policy_update",
        "category": "Notice",
        "label": "Terms or policy update",
        "audience": "everyone",
        "subject": "An update to our terms",
        "heading": "We have updated our terms",
        "body": "Hi {{first_name}},\n\nWe have made changes to our terms and privacy policy. In short: write the main change here.\n\nYou can read the full text at any time.",
        "cta_label": "Read the update",
        "cta_url": "/terms",
    },
    {
        "key": "blank",
        "category": "Other",
        "label": "Start from a blank message",
        "audience": "none",
        "subject": "",
        "heading": "",
        "body": "",
        "cta_label": "",
        "cta_url": "",
    },
]


@dataclass(frozen=True)
class Recipient:
    email: str
    name: str = ""
    user_id: int | None = None


@dataclass
class Audience:
    recipients: list[Recipient] = field(default_factory=list)
    from_segment: int = 0
    from_list: int = 0
    typed_already_users: int = 0
    skipped_suppressed: int = 0
    skipped_opted_out: int = 0
    duplicates: int = 0
    invalid: list[str] = field(default_factory=list)
    invalid_total: int = 0


def clean_email(value: str) -> str | None:
    try:
        return validate_email(value.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        return None


_SPLIT = re.compile(r"[\n\r;,\t]+")
_ANGLE = re.compile(r"^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>$")


def parse_addresses(text: str) -> tuple[list[tuple[str, str]], list[str]]:
    """Reads pasted or uploaded text into (email, name) pairs plus the pieces that were not email addresses.

    Handles one per line, comma or semicolon lists, `Name <a@b.com>`, and spreadsheet rows such as `Ada,ada@x.com` or
    `ada@x.com,Ada` (a row with an address and a word beside it takes the word as the name).
    """
    found: list[tuple[str, str]] = []
    bad: list[str] = []
    for line in re.split(r"[\n\r]+", text[:MAX_LIST_CHARS]):
        line = line.strip().strip('"')
        if not line:
            continue
        angle = _ANGLE.match(line)
        if angle:
            email = clean_email(angle.group(2))
            if email:
                found.append((email, angle.group(1).strip().strip('"')[:120]))
            else:
                bad.append(line[:80])
            continue
        parts = [p.strip().strip('"') for p in _SPLIT.split(line) if p.strip()]
        mails = [(p, clean_email(p)) for p in parts if "@" in p]
        words = [p for p in parts if "@" not in p]
        if not mails and words:
            if len(parts) == 1 and parts[0].lower() in {"email", "emails", "e-mail", "email address"}:
                continue  # a spreadsheet header row
            bad.extend(w[:80] for w in words)
            continue
        name = words[0][:120] if len(mails) == 1 and words and not words[0].lower().startswith("email") else ""
        for raw, ok in mails:
            if ok:
                found.append((ok, name))
            else:
                bad.append(raw[:80])
    return found, bad


def _segment_users(db: Session, segment: str, faculty_id: int | None, location_id: int | None):
    q = select(User).where(User.deleted_at.is_(None), User.status == "active", User.role.not_in(ADMIN_ROLES))
    has_shop = exists().where(Shop.user_id == User.id)
    if segment == "buyers":
        q = q.where(~has_shop)
    elif segment == "sellers":
        q = q.where(has_shop)
    elif segment in ("verified_sellers", "unverified_sellers"):
        cond = Shop.verification_status == "verified"
        q = q.where(exists().where(Shop.user_id == User.id, cond if segment == "verified_sellers" else ~cond))
    elif segment == "sellers_no_listings":
        q = q.where(
            exists().where(Shop.user_id == User.id),
            ~exists().where(Listing.shop_id == Shop.id, Shop.user_id == User.id, Listing.deleted_at.is_(None)),
        )
    elif segment == "unconfirmed":
        q = q.where(User.email_verified.is_(False))
    if faculty_id:
        q = q.where(User.faculty_id == faculty_id)
    if location_id:
        q = q.where(User.location_id == location_id)
    return db.scalars(q.order_by(User.id))


def resolve_audience(db: Session, segment: str, faculty_id: int | None, location_id: int | None, extra_text: str) -> Audience:
    """The final, de-duplicated list of people a campaign would go to, with counts of everyone left out and why."""
    if segment not in SEGMENTS:
        raise ValueError("Unknown audience")
    out = Audience()
    suppressed = set(db.scalars(select(EmailSuppression.email)))
    seen: set[str] = set()

    def add(email: str, name: str, user: User | None, *, kind: str) -> None:
        if email in seen:
            out.duplicates += 1
            return
        seen.add(email)
        if email in suppressed:
            out.skipped_suppressed += 1
            return
        if user is not None and not user.notify_optional:
            out.skipped_opted_out += 1
            return
        out.recipients.append(Recipient(email=email, name=name or (user.full_name if user else ""), user_id=user.id if user else None))
        if kind == "segment":
            out.from_segment += 1
        else:
            out.from_list += 1

    if segment == "waitlist":
        users_by_email = {u.email.lower(): u for u in db.scalars(select(User).where(User.deleted_at.is_(None)))}
        for w in db.scalars(select(WaitlistEntry).order_by(WaitlistEntry.created_at)):
            email = w.email.strip().lower()
            add(email, w.name, users_by_email.get(email), kind="segment")
    elif segment != "none":
        for u in _segment_users(db, segment, faculty_id, location_id):
            add(u.email.lower(), u.full_name, u, kind="segment")

    pairs, bad = parse_addresses(extra_text)
    out.invalid_total = len(bad)
    out.invalid = bad[:20]
    if pairs:
        wanted = sorted({e for e, _ in pairs})
        existing: dict[str, User] = {}
        for i in range(0, len(wanted), 500):
            for u in db.scalars(select(User).where(func.lower(User.email).in_(wanted[i : i + 500]))):
                existing[u.email.lower()] = u
        for email, name in pairs:
            user = existing.get(email)
            if user is not None and email not in seen:
                out.typed_already_users += 1
            add(email, name, user, kind="list")
    if len(out.recipients) > MAX_RECIPIENTS:
        raise ValueError(
            f"That is {len(out.recipients)} people. One campaign can go to at most {MAX_RECIPIENTS}; split it into smaller ones."
        )
    return out


# ---- building the email ----


def first_name(name: str) -> str:
    words = (name or "").split()
    if not words:
        return "there"
    word = words[0]
    return word.capitalize() if word.islower() or word.isupper() else word


def merge(text: str, name: str) -> str:
    return text.replace("{{first_name}}", first_name(name))


def unsubscribe_token(email: str) -> str:
    return create_token(email.lower(), purpose="unsub", minutes=60 * 24 * 730)


def read_unsubscribe_token(token: str) -> str | None:
    try:
        claims = decode_local_token(token)
    except jwt.PyJWTError:
        return None
    return str(claims["sub"]).lower() if claims.get("purpose") == "unsub" and claims.get("sub") else None


def unsubscribe_url(email: str) -> str:
    return f"{get_settings().web_url.rstrip('/')}/unsubscribe?token={unsubscribe_token(email)}"


def render_campaign(
    subject: str, heading: str, body: str, cta_label: str, cta_url: str, *, name: str = "", email: str = "", preview: bool = False
) -> Message:
    """The finished email for one person. Everything typed by an Admin is escaped; blank lines make paragraphs."""
    subject = merge(subject, name).strip()
    heading = merge(heading, name).strip()
    paragraphs = [merge(p, name).strip() for p in re.split(r"\n\s*\n", body.strip()) if p.strip()]
    link = absolute(cta_url) if cta_url.strip() else ""
    unsub = unsubscribe_url(email) if email and not preview else f"{get_settings().web_url.rstrip('/')}/unsubscribe"
    inner = _heading(heading) if heading else ""
    inner += "".join(
        f'<p style="margin:0 0 12px 0;font-size:16px;line-height:25px;color:{MUTED}">{escape(p).replace(chr(10), "<br>")}</p>'
        for p in paragraphs
    )
    if cta_label.strip() and link:
        inner += _button(cta_label.strip(), link)
    footer = (
        "You are getting this because you have a Kampus Trade account, or you asked to hear from us.<br>"
        f'<a href="{escape(unsub, quote=True)}" style="color:{FOREST};font-weight:600">Unsubscribe</a> if you would rather not get these emails.'
    )
    html = _layout(subject, (paragraphs[0] if paragraphs else heading)[:110], inner, footer=footer)
    text_parts = [heading] if heading else []
    text_parts += paragraphs
    if cta_label.strip() and link:
        text_parts.append(f"{cta_label.strip()}: {link}")
    text_parts.append(f"To stop getting these emails: {unsub}")
    return Message(subject=subject, text="\n\n".join(text_parts), html=html)


def sent_in_last_day(db: Session) -> int:
    from app.db import utcnow
    from app.models.system import EmailRecipient

    since: datetime = utcnow() - timedelta(hours=24)
    return (
        db.scalar(select(func.count()).select_from(EmailRecipient).where(EmailRecipient.status == "sent", EmailRecipient.sent_at >= since))
        or 0
    )
