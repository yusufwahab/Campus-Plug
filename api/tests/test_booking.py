from datetime import UTC, datetime, timedelta

import pytest

import app.jobs.orders  # noqa: F401  (registers the reminder job)
from app.db import utcnow
from app.features.orders.booking import LAGOS
from app.jobs.core import run_due
from app.models.commerce import Order
from app.models.social import Notification
from tests.test_marketplace import category_id
from tests.test_orders_payments import API, NAIRA, Trade

EVERY_DAY = [{"day": d, "start": "16:00", "end": "18:00"} for d in range(7)]


@pytest.fixture(autouse=True)
def _clean_local_provider():
    from app.adapters.payments import LocalProvider

    LocalProvider.transactions.clear()


def service(client, h, db, **over):
    fields = dict(
        type="service", category_id=category_id(db, "services"), condition=None, quantity=1, price_kobo=5_000 * NAIRA,
        duration_min=60, hours=EVERY_DAY, places=["seller", "campus"],
    )  # fmt: skip
    return Trade(client, h, db, **{**fields, **over})


def slots(t):
    res = t.client.get(f"{API}/listings/{t.listing['public_id']}/availability")
    assert res.status_code == 200, res.text
    return res.json()


def test_slots_come_from_weekly_hours_in_lagos_time(client, h, db):
    t = service(client, h, db)
    body = slots(t)
    assert body["duration_min"] == 60 and body["places"] == ["seller", "campus"]
    # Two one-hour slots a day, 4 PM and 5 PM Lagos time (3 PM and 4 PM UTC).
    some_day = body["days"][-1]
    assert [s["label"] for s in some_day["slots"]] == ["4:00 PM", "5:00 PM"]
    assert datetime.fromisoformat(some_day["slots"][0]["at"]).astimezone(LAGOS).hour == 16


def test_a_taken_slot_disappears_and_cannot_be_double_booked(client, h, db):
    t = service(client, h, db)
    at = slots(t)["days"][-1]["slots"][0]["at"]
    t.paid_order(booking_at=at, booking_place="seller")
    assert at not in [s["at"] for d in slots(t)["days"] for s in d["slots"]]
    res = client.post(f"{API}/orders", json={"listing_id": t.listing["public_id"], "booking_at": at}, headers=t.buyer_headers)
    assert res.status_code == 409


def test_capacity_lets_several_people_share_a_slot(client, h, db):
    t = service(client, h, db, capacity=2)
    at = slots(t)["days"][-1]["slots"][0]["at"]
    t.paid_order(booking_at=at)
    assert at in [s["at"] for d in slots(t)["days"] for s in d["slots"]]


def test_times_outside_hours_and_places_not_offered_are_refused(client, h, db):
    t = service(client, h, db)
    day = datetime.fromisoformat(slots(t)["days"][-1]["slots"][0]["at"])
    off_hours = (day + timedelta(hours=5)).isoformat()
    res = client.post(f"{API}/orders", json={"listing_id": t.listing["public_id"], "booking_at": off_hours}, headers=t.buyer_headers)
    assert res.status_code == 409
    good = day.isoformat()
    bad_place = {"listing_id": t.listing["public_id"], "booking_at": good, "booking_place": "buyer"}
    assert client.post(f"{API}/orders", json=bad_place, headers=t.buyer_headers).status_code == 422
    no_spot = {**bad_place, "booking_place": "campus"}
    assert client.post(f"{API}/orders", json=no_spot, headers=t.buyer_headers).status_code == 422
    order = t.order(booking_at=good, booking_place="campus", booking_place_note="Faculty of Science")
    assert order["booking_place"] == "campus" and order["booking_place_note"] == "Faculty of Science"


def test_reschedule_needs_the_other_side_to_accept(client, h, db):
    t = service(client, h, db)
    days = slots(t)["days"]
    first, second = days[-1]["slots"][0]["at"], days[-2]["slots"][1]["at"]
    oid = t.paid_order(booking_at=first)
    t.act(oid, "accept")
    moved = t.act(oid, "reschedule", {"booking_at": second}, who="buyer")
    assert moved["proposed_by_me"] is True and "reschedule_pending" in moved["actions"]
    t.act(oid, "reschedule/accept", who="buyer", expect=409)  # you cannot accept your own suggestion
    done = t.act(oid, "reschedule/accept")
    assert datetime.fromisoformat(done["booking_at"]) == datetime.fromisoformat(second) and done["proposed_booking_at"] is None
    # The old slot is free again, the new one is taken.
    free = [s["at"] for d in slots(t)["days"] for s in d["slots"]]
    assert first in free and second not in free


def test_declining_a_new_time_keeps_the_original(client, h, db):
    t = service(client, h, db)
    first = slots(t)["days"][-1]["slots"][0]["at"]
    oid = t.paid_order(booking_at=first)
    later = (utcnow() + timedelta(days=3, hours=2)).replace(microsecond=0).isoformat()
    t.act(oid, "reschedule", {"booking_at": later})  # sellers may offer any time
    kept = t.act(oid, "reschedule/decline", who="buyer")
    assert datetime.fromisoformat(kept["booking_at"]) == datetime.fromisoformat(first) and kept["proposed_booking_at"] is None


def test_reminders_go_to_both_sides_once_each(client, h, db):
    t = service(client, h, db)
    oid = t.paid_order(booking_at=slots(t)["days"][-1]["slots"][0]["at"])
    order = db.query(Order).filter_by(public_id=oid).one()
    order.booking_at = utcnow() + timedelta(hours=5)
    db.commit()
    count = lambda: db.query(Notification).filter_by(kind="order.reminder").count()  # noqa: E731
    run_due(db, utcnow())
    assert count() == 2
    order.booking_at = utcnow() + timedelta(minutes=40)
    db.commit()
    from app.models.system import Job

    db.query(Job).filter(Job.kind == "booking_reminders").delete()
    db.commit()
    run_due(db, utcnow())
    assert count() == 4
    db.query(Job).filter(Job.kind == "booking_reminders").delete()
    db.commit()
    run_due(db, utcnow())
    assert count() == 4  # no repeats


def test_listings_without_hours_keep_free_choice(client, h, db):
    t = service(client, h, db, hours=[])
    assert slots(t)["days"] == []
    at = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    assert t.order(booking_at=at)["booking_place"] == "seller"
