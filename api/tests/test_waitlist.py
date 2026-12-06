from sqlalchemy import func, select

from app.models.system import WaitlistEntry

API = "/api/v1"


def join(client, **over):
    body = {"name": "Ada Obi", "email": "Ada@Example.com ", "phone": "08031234567", "source": "flyer-1"}
    return client.post(f"{API}/waitlist", json={**body, **over})


def count(db):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(WaitlistEntry))


def test_joining_saves_a_clean_row(client, db):
    assert join(client).status_code == 201
    row = db.scalar(select(WaitlistEntry))
    assert (row.name, row.email, row.phone, row.source) == ("Ada Obi", "ada@example.com", "+2348031234567", "flyer-1")


def test_phone_and_source_are_optional(client, db):
    assert join(client, phone="", source=None).status_code == 201
    row = db.scalar(select(WaitlistEntry))
    assert row.phone is None and row.source is None


def test_same_email_twice_still_succeeds_and_keeps_one_row(client, db):
    assert join(client).status_code == 201
    assert join(client, email="ADA@example.com", name="Someone Else", source="other").status_code == 201
    assert count(db) == 1
    assert db.scalar(select(WaitlistEntry)).source == "flyer-1"  # the first sign-up is kept


def test_bad_input_is_refused(client, db):
    assert join(client, email="not-an-email").status_code == 422
    assert join(client, name="   ").status_code == 422
    assert join(client, phone="12345").status_code == 422
    assert count(db) == 0


def test_a_filled_honeypot_looks_like_success_but_saves_nothing(client, db):
    assert join(client, website="http://spam.example").status_code == 201
    assert count(db) == 0


def test_only_admins_see_the_list_and_the_csv(client, h):
    join(client)
    h.make_user("buyer@example.com")
    assert client.get(f"{API}/admin/waitlist").status_code == 401
    assert client.get(f"{API}/admin/waitlist", headers=h.login("buyer@example.com")).status_code == 403
    h.make_user("boss@example.com", role="admin")
    admin = h.login("boss@example.com")
    page = client.get(f"{API}/admin/waitlist", headers=admin).json()
    assert page["total"] == 1 and page["items"][0]["email"] == "ada@example.com"
    csv = client.get(f"{API}/admin/exports/waitlist.csv", headers=admin)
    assert csv.status_code == 200
    assert csv.text.splitlines()[0] == "name,email,phone,source,created_at"
    assert "ada@example.com" in csv.text
