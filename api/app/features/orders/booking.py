"""Service bookings: open slots from a seller's weekly hours, with no double-booking.

Times are worked out in Lagos time (UTC+1 all year, no daylight saving) and stored in UTC.
"""

from datetime import UTC, date, datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db import utcnow
from app.models.catalogue import Listing
from app.models.commerce import Order
from app.settings_store import get_setting

LAGOS = timezone(timedelta(hours=1))
# A booking holds its slot from the moment the order exists. Unpaid ones only hold it briefly,
# so someone who leaves checkout does not block the time for everybody else.
HOLDING = ("paid", "accepted", "preparing", "ready", "delivered")
UNPAID_HOLD = timedelta(minutes=30)
DEFAULT_LENGTH = 60


def length_of(listing: Listing) -> timedelta:
    return timedelta(minutes=listing.duration_min or DEFAULT_LENGTH)


def _hm(value: str) -> tuple[int, int]:
    h, m = value.split(":")
    return int(h), int(m)


def slots_on(listing: Listing, day: date) -> list[datetime]:
    """Every start time the seller's hours allow on this day (UTC), before removing taken ones."""
    out: list[datetime] = []
    step = length_of(listing)
    for r in listing.hours or []:
        if int(r["day"]) != day.weekday():
            continue
        (sh, sm), (eh, em) = _hm(r["start"]), _hm(r["end"])
        start = datetime(day.year, day.month, day.day, sh, sm, tzinfo=LAGOS)
        end = datetime(day.year, day.month, day.day, eh, em, tzinfo=LAGOS)
        t = start
        while t + step <= end:
            out.append(t.astimezone(UTC))
            t += step
    return sorted(set(out))


def _busy(db: Session, listing: Listing, start: datetime, end: datetime, exclude_order_id: int | None) -> list[datetime]:
    """Start times of bookings for this listing that might overlap [start, end)."""
    now = utcnow()
    length = length_of(listing)
    query = select(Order.booking_at).where(
        Order.listing_id == listing.id,
        Order.booking_at.is_not(None),
        Order.booking_at < end,
        Order.booking_at > start - length,
        or_(Order.status.in_(HOLDING), (Order.status == "pending_payment") & (Order.created_at > now - UNPAID_HOLD)),
    )
    if exclude_order_id is not None:
        query = query.where(Order.id != exclude_order_id)
    return [b for b in db.scalars(query) if b is not None]


def _free(listing: Listing, slot: datetime, busy: list[datetime]) -> bool:
    length = length_of(listing)
    overlapping = sum(1 for b in busy if b < slot + length and slot < b + length)
    return overlapping < max(listing.capacity or 1, 1)


def open_days(db: Session, listing: Listing, now: datetime | None = None) -> list[tuple[date, list[datetime]]]:
    """The next few days that still have a free slot, each with its free start times."""
    now = now or utcnow()
    earliest = now + timedelta(minutes=int(get_setting(db, "booking_notice_minutes")))
    today = now.astimezone(LAGOS).date()
    days = int(get_setting(db, "booking_days_ahead"))
    window_end = datetime(today.year, today.month, today.day, tzinfo=LAGOS) + timedelta(days=days + 1)
    busy = _busy(db, listing, now, window_end.astimezone(UTC), None)
    out = []
    for i in range(days + 1):
        day = today + timedelta(days=i)
        free = [s for s in slots_on(listing, day) if s >= earliest and _free(listing, s, busy)]
        if free:
            out.append((day, free))
    return out


def is_open(db: Session, listing: Listing, at: datetime, exclude_order_id: int | None = None) -> bool:
    """True when `at` is one of the listing's slots, far enough ahead, inside the booking window and not full."""
    at = at.astimezone(UTC) if at.tzinfo else at.replace(tzinfo=UTC)
    now = utcnow()
    if at < now + timedelta(minutes=int(get_setting(db, "booking_notice_minutes"))):
        return False
    if at > now + timedelta(days=int(get_setting(db, "booking_days_ahead")) + 1):
        return False
    if at not in slots_on(listing, at.astimezone(LAGOS).date()):
        return False
    length = length_of(listing)
    return _free(listing, at, _busy(db, listing, at - length, at + length, exclude_order_id))


def label(at: datetime) -> str:
    local = at.astimezone(LAGOS)
    return local.strftime("%I:%M %p").lstrip("0")


def when(at: datetime) -> str:
    """A short human time for notifications, e.g. 'Tue 9 Dec, 4:30 PM'."""
    local = at.astimezone(LAGOS)
    return f"{local.strftime('%a')} {local.day} {local.strftime('%b')}, {label(at)}"


def count_upcoming(db: Session, listing_id: int) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(Order.listing_id == listing_id, Order.status.in_(HOLDING), Order.booking_at > utcnow())
        )
        or 0
    )
