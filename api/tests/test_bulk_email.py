import pytest
from sqlalchemy import select

import app.jobs.email_campaigns  # noqa: F401  (registers the sending job)
from app.adapters.email import LocalEmail
from app.bulk_email import parse_addresses, read_unsubscribe_token, render_campaign, unsubscribe_token
from app.jobs.core import run_due
from app.models.catalogue import Shop
from app.models.system import EmailCampaign, EmailSuppression, WaitlistEntry
from tests.test_trust_admin import grant  # noqa: F401

API = "/api/v1/admin/email"
CONTENT = {
    "subject": "Hello {{first_name}}",
    "heading": "Big news",
    "body": "Something good.\n\nRead on.",
    "cta_label": "Open",
    "cta_url": "/",
}


@pytest.fixture()
def admin(h):
    h.make_user("boss@example.com", role="super_admin", mfa_enabled=True)
    return h.login("boss@example.com")


def make_shop(h, email, status="unverified"):
    user = h.make_user(email)
    h.db.add(Shop(public_id=f"CP-SL-{user.id}", user_id=user.id, slug=f"s{user.id}", name="S", campus_id=1, verification_status=status))
    h.db.commit()
    return user


def create(client, admin, **over):
    body = {**CONTENT, "segment": "none", "addresses": "", "reason": "Launch week", **over}
    return client.post(f"{API}/campaigns", headers=admin, json=body)


def test_parsing_handles_pastes_lists_and_spreadsheet_rows():
    found, bad = parse_addresses("Email\nAda <ada@x.com>\nbola@x.com, chi@x.com; dee@x.com\nEmeka,emeka@x.com\nnot-an-email\nBAD@@x")
    assert [e for e, _ in found] == ["ada@x.com", "bola@x.com", "chi@x.com", "dee@x.com", "emeka@x.com"]
    assert dict(found)["ada@x.com"] == "Ada" and dict(found)["emeka@x.com"] == "Emeka"
    assert "not-an-email" in bad and len(bad) == 2


def test_only_admins_can_use_it(client, h):
    h.make_user("stu@example.com")
    stu = h.login("stu@example.com")
    assert client.get(f"{API}/info", headers=stu).status_code == 403
    assert client.get(f"{API}/info").status_code in (401, 403)


def test_segments_split_buyers_and_sellers_and_skip_admins(client, h, admin):
    h.make_user("buyer@example.com")
    make_shop(h, "seller@example.com")
    make_shop(h, "verified@example.com", "verified")

    def count(segment):
        return client.post(f"{API}/audience", headers=admin, json={"segment": segment}).json()["total"]

    assert count("buyers") == 1
    assert count("sellers") == 2
    assert count("verified_sellers") == 1
    assert count("unverified_sellers") == 1
    assert count("sellers_no_listings") == 2
    assert count("everyone") == 3  # the admin is never emailed as a user


def test_typed_list_is_cleaned_deduplicated_and_linked_to_existing_users(client, h, admin):
    h.make_user("known@example.com")
    res = client.post(
        f"{API}/audience", headers=admin, json={"segment": "none", "addresses": "new@x.com\nNEW@x.com, known@example.com\nrubbish"}
    ).json()
    assert res["total"] == 2 and res["duplicates"] == 1 and res["typed_already_users"] == 1 and res["invalid"] == ["rubbish"]


def test_waitlist_unsubscribed_and_opted_out_people_are_left_out(client, h, db, admin):
    db.add(WaitlistEntry(name="Wendy Wait", email="wendy@x.com"))
    db.add(WaitlistEntry(name="Gone", email="gone@x.com"))
    db.add(EmailSuppression(email="gone@x.com"))
    h.make_user("quiet@example.com", notify_optional=False)
    db.commit()
    wait = client.post(f"{API}/audience", headers=admin, json={"segment": "waitlist"}).json()
    assert wait["total"] == 1 and wait["skipped_suppressed"] == 1
    everyone = client.post(f"{API}/audience", headers=admin, json={"segment": "everyone"}).json()
    assert everyone["total"] == 0 and everyone["skipped_opted_out"] == 1


def test_a_campaign_needs_the_confirmed_count_and_a_reason_and_is_logged(client, h, db, admin):
    bad = create(client, admin, addresses="a@x.com\nb@x.com", confirm_count=5)
    assert bad.status_code == 409
    ok = create(client, admin, addresses="a@x.com\nb@x.com", confirm_count=2)
    assert ok.status_code == 201 and ok.json()["queued"] == 2
    assert create(client, admin, addresses="a@x.com\nb@x.com", confirm_count=2).status_code == 409  # double click
    assert db.scalar(select(EmailCampaign).where(EmailCampaign.id == ok.json()["id"])).status == "sending"


def test_the_job_sends_in_batches_within_the_daily_limit_and_finishes(client, h, db, admin):
    from app.models.system import Setting
    from app.settings_store import DEFAULTS  # noqa: F401

    db.add_all([Setting(key="bulk_email_batch_size", value=2), Setting(key="bulk_email_daily_limit", value=3)])
    db.commit()
    LocalEmail.outbox.clear()
    res = create(client, admin, addresses="\n".join(f"p{i}@x.com" for i in range(5)), confirm_count=5).json()
    run_due(db)
    assert len(LocalEmail.outbox) == 2
    # run the job again straight away: another batch is allowed, but the daily limit of 3 stops the rest
    from datetime import timedelta

    from app.db import utcnow
    from app.jobs.core import _recurring  # noqa: F401

    run_due(db, now=utcnow() + timedelta(minutes=6))
    assert len(LocalEmail.outbox) == 3
    detail = client.get(f"{API}/campaigns/{res['id']}", headers=admin).json()
    assert detail["sent"] == 3 and detail["queued"] == 2 and detail["status"] == "sending"
    assert "Unsubscribe" in LocalEmail.html_outbox[-1]


def test_a_finished_campaign_is_marked_done_and_cancel_stops_the_rest(client, h, db, admin):
    LocalEmail.outbox.clear()
    one = create(client, admin, subject="First one", addresses="a@x.com", confirm_count=1).json()
    two = create(client, admin, subject="Second one", addresses="b@x.com\nc@x.com", confirm_count=2).json()
    stopped = client.post(f"{API}/campaigns/{two['id']}/cancel", headers=admin, json={"reason": "Wrong text"}).json()
    assert stopped["status"] == "cancelled" and stopped["skipped"] == 2
    run_due(db)
    assert [m[0] for m in LocalEmail.outbox] == ["a@x.com"]
    assert client.get(f"{API}/campaigns/{one['id']}", headers=admin).json()["status"] == "done"
    assert client.post(f"{API}/campaigns/{one['id']}/cancel", headers=admin, json={"reason": "Too late"}).status_code == 409


def test_unsubscribing_stops_future_emails_and_opts_the_account_out(client, h, db, admin):
    user = h.make_user("leaver@example.com")
    token = unsubscribe_token("Leaver@Example.com")
    assert read_unsubscribe_token(token) == "leaver@example.com"
    assert client.get("/api/v1/unsubscribe", params={"token": token}).json()["email"].endswith("@example.com")
    assert client.post("/api/v1/unsubscribe", json={"token": token}).status_code == 204
    assert client.post("/api/v1/unsubscribe", json={"token": token}).status_code == 204  # twice is fine
    db.refresh(user)
    assert user.notify_optional is False and db.get(EmailSuppression, "leaver@example.com") is not None
    assert client.post("/api/v1/unsubscribe", json={"token": "forged"}).status_code == 400
    assert client.post(f"{API}/audience", headers=admin, json={"segment": "none", "addresses": "leaver@example.com"}).json()["total"] == 0


def test_the_message_is_escaped_and_personal():
    msg = render_campaign(
        "Hi {{first_name}}", "<b>Head</b>", "Line <script>x</script>", "Go", "/seller", name="ADA OKAFOR", email="a@x.com"
    )
    assert msg.subject == "Hi Ada" and "<script>" not in msg.html and "&lt;script&gt;" in msg.html
    assert "/seller" in msg.html and "unsubscribe?token=" in msg.text


def test_test_send_goes_to_the_admin_and_preview_renders(client, h, admin):
    LocalEmail.outbox.clear()
    assert client.post(f"{API}/test", headers=admin, json=CONTENT).status_code == 204
    assert LocalEmail.outbox[-1][0] == "boss@example.com" and LocalEmail.outbox[-1][1].startswith("[Test]")
    assert "Big news" in client.post(f"{API}/render", headers=admin, json=CONTENT).json()["html"]


def test_production_without_a_bulk_sender_refuses_to_send(client, h, admin, monkeypatch):
    monkeypatch.setattr("app.features.admin.mailing.bulk_email_ready", lambda: False)
    assert create(client, admin, addresses="a@x.com", confirm_count=1).status_code == 409
    assert client.post(f"{API}/test", headers=admin, json=CONTENT).status_code == 409


def test_info_lists_templates_and_segments(client, h, admin):
    info = client.get(f"{API}/info", headers=admin).json()
    assert any(t["key"] == "invite_buy" for t in info["templates"]) and "buyers" in [s["key"] for s in info["segments"]]
    assert info["ready"] is True and info["daily_limit"] == 300
