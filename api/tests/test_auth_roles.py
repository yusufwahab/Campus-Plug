from app.models.identity import UserPermission
from app.models.system import ActivityLog

API = "/api/v1"


def signup(client, email="ada@example.com", phone="08031234567"):
    return client.post(f"{API}/auth/signup", json={"email": email, "password": "password123", "full_name": "Ada Obi", "phone": phone})


def test_signup_login_me(client):
    res = signup(client)
    assert res.status_code == 201
    token = res.json()["token"]
    me = client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["email"] == "ada@example.com"
    assert me["role"] == "buyer"
    assert me["phone"] == "+2348031234567"
    assert me["email_verified"] is False
    assert client.post(f"{API}/auth/login", json={"email": "ada@example.com", "password": "password123"}).status_code == 200
    assert client.post(f"{API}/auth/login", json={"email": "ada@example.com", "password": "wrong-pass"}).status_code == 401


def test_duplicate_email_and_bad_phone_rejected(client):
    assert signup(client).status_code == 201
    assert signup(client).status_code == 409
    assert signup(client, email="x@example.com", phone="123").status_code == 422


def test_login_is_rate_limited(client):
    for _ in range(10):
        client.post(f"{API}/auth/login", json={"email": "nobody@example.com", "password": "password123"})
    assert client.post(f"{API}/auth/login", json={"email": "nobody@example.com", "password": "password123"}).status_code == 429


def emailed_code(to: str) -> str:
    """The 6-digit code in the latest message the local (test) email sender kept for this address."""
    import re

    from app.adapters.email import LocalEmail

    body = [b for t, _, b in LocalEmail.outbox if t == to][-1]
    return re.search(r"(\d{6})", body).group(1)  # type: ignore[union-attr]


def test_signup_emails_a_code_and_it_confirms_the_address(client):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    code = emailed_code("ada@example.com")
    wrong = "000000" if code != "000000" else "111111"
    assert client.post(f"{API}/auth/email/verify", json={"code": wrong}, headers=headers).status_code == 400
    assert client.get(f"{API}/me", headers=headers).json()["email_verified"] is False
    assert client.post(f"{API}/auth/email/verify", json={"code": code}, headers=headers).status_code == 200
    assert client.get(f"{API}/me", headers=headers).json()["email_verified"] is True
    assert client.post(f"{API}/auth/email/send", headers=headers).status_code == 409  # already confirmed


def test_resending_replaces_the_old_code(client):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    first = emailed_code("ada@example.com")
    sent = client.post(f"{API}/auth/email/send", headers=headers).json()
    second = sent["dev_code"]
    assert second == emailed_code("ada@example.com")
    if first != second:
        assert client.post(f"{API}/auth/email/verify", json={"code": first}, headers=headers).status_code == 400
    assert client.post(f"{API}/auth/email/verify", json={"code": second}, headers=headers).status_code == 200


def test_email_code_locks_after_five_wrong_attempts(client):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    code = emailed_code("ada@example.com")
    wrong = "111111" if code != "111111" else "222222"
    for _ in range(5):
        client.post(f"{API}/auth/email/verify", json={"code": wrong}, headers=headers)
    assert client.post(f"{API}/auth/email/verify", json={"code": code}, headers=headers).status_code == 400


def test_email_code_must_be_six_digits(client):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    assert client.post(f"{API}/auth/email/verify", json={"code": "12ab56"}, headers=headers).status_code == 422


def test_reset_email_carries_an_absolute_link_to_the_site(client):
    signup(client)
    from app.adapters.email import LocalEmail

    client.post(f"{API}/auth/forgot", json={"email": "ada@example.com"})
    body = [b for t, s, b in LocalEmail.outbox if t == "ada@example.com" and "Reset" in s][-1]
    assert "http://localhost:3000/reset-password?token=" in body


def test_onboarding_validates_campus_and_location(client, db):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    campuses = client.get(f"{API}/campuses").json()
    assert [c["slug"] for c in campuses] == ["unilag"]
    locs = client.get(f"{API}/locations").json()
    kinds = {k: [x for x in locs if x["kind"] == k] for k in ("hall", "faculty", "district", "area")}
    assert len(kinds["hall"]) == 15 and kinds["hall"][0]["name"] == "Madam Tinubu Hall (MTH)"
    assert len(kinds["faculty"]) == 10 and len(kinds["district"]) == 11 and len(kinds["area"]) == 2
    faculty = kinds["faculty"][0]["id"]
    body = {
        "campus_id": campuses[0]["id"],
        "stay_type": "hostel",
        "location_id": locs[0]["id"],
        "faculty_id": faculty,
        "interests": ["food"],
    }
    ok = client.post(f"{API}/me/onboarding", json=body, headers=headers)
    assert ok.status_code == 200 and ok.json()["onboarded"] is True
    # Where they stay and their faculty are both compulsory.
    assert client.post(f"{API}/me/onboarding", json={**body, "faculty_id": None}, headers=headers).status_code == 422
    assert client.post(f"{API}/me/onboarding", json={k: v for k, v in body.items() if k != "stay_type"}, headers=headers).status_code == 422
    assert client.post(f"{API}/me/onboarding", json={"campus_id": 999}, headers=headers).status_code == 422


def test_onboarding_hostel_off_campus_faculty_and_typed_other(client, db):
    headers = {"Authorization": f"Bearer {signup(client).json()['token']}"}
    campus = client.get(f"{API}/campuses").json()[0]["id"]
    locs = client.get(f"{API}/locations").json()
    hall = next(x for x in locs if x["kind"] == "hall")
    district = next(x for x in locs if x["kind"] == "district")
    faculty = next(x for x in locs if x["kind"] == "faculty")

    def post(**body):
        # The faculty is compulsory, so every call has one unless the test says otherwise.
        return client.post(f"{API}/me/onboarding", json={"campus_id": campus, "faculty_id": faculty["id"], **body}, headers=headers)

    # In a hostel: a hall from the list, plus a faculty.
    res = post(stay_type="hostel", location_id=hall["id"], faculty_id=faculty["id"])
    assert res.status_code == 200
    assert res.json()["stay_type"] == "hostel" and res.json()["location_id"] == hall["id"] and res.json()["faculty_id"] == faculty["id"]
    # A neighbourhood is not a hall, and a hall is not a neighbourhood.
    assert post(stay_type="hostel", location_id=district["id"]).status_code == 422
    assert post(stay_type="off_campus", location_id=hall["id"]).status_code == 422
    # A faculty must be a faculty.
    assert post(stay_type="hostel", location_id=hall["id"], faculty_id=hall["id"]).status_code == 422

    # Not in a hostel: a listed neighbourhood.
    res = post(stay_type="off_campus", location_id=district["id"])
    assert res.status_code == 200 and res.json()["stay_type"] == "off_campus" and res.json()["location_other"] == ""

    # Not listed: they type it. Nothing at all is not enough, and a room number is refused.
    res = post(stay_type="off_campus", location_other="  Ojuelegba   Road ")
    assert res.status_code == 200 and res.json()["location_other"] == "Ojuelegba Road" and res.json()["location_id"] is None
    assert post(stay_type="hostel").status_code == 422
    assert post(stay_type="hostel", location_other="Room 204 Fagunwa").status_code == 422
    # A listed place wins over typed text.
    res = post(stay_type="hostel", location_id=hall["id"], location_other="Somewhere else")
    assert res.json()["location_other"] == ""

    # A faculty that is not in the list can be typed; a listed one wins.
    res = post(stay_type="hostel", location_id=hall["id"], faculty_id=None, faculty_other="  Faculty of   Aviation ")
    assert res.status_code == 200 and res.json()["faculty_other"] == "Faculty of Aviation" and res.json()["faculty_id"] is None
    res = post(stay_type="hostel", location_id=hall["id"], faculty_id=faculty["id"], faculty_other="Ignored")
    assert res.json()["faculty_other"] == "" and res.json()["faculty_id"] == faculty["id"]
    assert post(stay_type="hostel", location_id=hall["id"], faculty_id=None, faculty_other="x").status_code == 422
    assert post(stay_type="hostel", location_id=hall["id"], faculty_id=None).status_code == 422  # no faculty at all

    # Department is optional, and a listed one must belong to the listed faculty.
    mine = next(d for d in client.get(f"{API}/departments", params={"faculty_id": faculty["id"]}).json())
    other = next(d for d in client.get(f"{API}/departments").json() if d["faculty_id"] != faculty["id"])
    res = post(stay_type="hostel", location_id=hall["id"], department_id=mine["id"])
    assert res.status_code == 200 and res.json()["department_id"] == mine["id"] and res.json()["department_other"] == ""
    assert post(stay_type="hostel", location_id=hall["id"], department_id=other["id"]).status_code == 422
    assert (
        post(
            stay_type="hostel", location_id=hall["id"], faculty_id=None, faculty_other="Faculty of Aviation", department_id=mine["id"]
        ).status_code
        == 422
    )
    # Not listed: typed text, with or without a listed faculty. A listed department wins over typed text.
    res = post(stay_type="hostel", location_id=hall["id"], department_other="  Data   Science ")
    assert res.json()["department_other"] == "Data Science" and res.json()["department_id"] is None
    res = post(
        stay_type="hostel", location_id=hall["id"], faculty_id=None, faculty_other="Faculty of Aviation", department_other="Pilot Studies"
    )
    assert res.status_code == 200 and res.json()["department_other"] == "Pilot Studies"
    res = post(stay_type="hostel", location_id=hall["id"], department_id=mine["id"], department_other="Ignored")
    assert res.json()["department_other"] == ""
    assert post(stay_type="hostel", location_id=hall["id"], department_other="x").status_code == 422
    assert post(stay_type="hostel", location_id=hall["id"]).json()["department_id"] is None  # skipping it is fine


def test_all_categories_seeded(client):
    names = [c["name"] for c in client.get(f"{API}/categories").json()]
    assert names == ["Food", "Fashion", "Beauty", "Gadgets", "Services", "Accessories", "Academic", "Others"]


def test_guest_is_blocked(client):
    assert client.get(f"{API}/me").status_code == 401
    assert client.get(f"{API}/admin/users").status_code == 401


def test_buyer_cannot_use_admin_endpoints(client, h):
    h.make_user("buyer@example.com")
    headers = h.login("buyer@example.com")
    assert client.get(f"{API}/admin/users", headers=headers).status_code == 403


def test_admin_needs_two_step_sign_in(client, h):
    from app.adapters.email import LocalEmail

    admin = h.make_user("boss@example.com", role="admin")
    before = len(LocalEmail.outbox)
    first = client.post(f"{API}/auth/login", json={"email": "boss@example.com", "password": "password123"}).json()
    assert first["token"] is None and first["mfa_required"] is True
    # the second step is a code sent to the admin's email
    assert len(LocalEmail.outbox) == before + 1 and LocalEmail.outbox[-1][0] == "boss@example.com"
    assert first["dev_code"] in LocalEmail.outbox[-1][2]
    # an mfa token is not a session
    assert client.get(f"{API}/admin/users", headers={"Authorization": f"Bearer {first['mfa_token']}"}).status_code == 401
    wrong = "000000" if first["dev_code"] != "000000" else "111111"
    assert client.post(f"{API}/auth/mfa/verify", json={"mfa_token": first["mfa_token"], "code": wrong}).status_code == 400
    done = client.post(f"{API}/auth/mfa/verify", json={"mfa_token": first["mfa_token"], "code": first["dev_code"]}).json()
    headers = {"Authorization": f"Bearer {done['token']}"}
    assert client.get(f"{API}/admin/users", headers=headers).status_code == 200
    db_admin = h.db.get(type(admin), admin.id)
    assert db_admin.mfa_enabled is True
    # a used code cannot be used again
    assert client.post(f"{API}/auth/mfa/verify", json={"mfa_token": first["mfa_token"], "code": first["dev_code"]}).status_code == 400


def test_admin_can_get_a_new_code_and_the_old_one_stops_working(client, h):
    h.make_user("boss@example.com", role="admin")
    first = client.post(f"{API}/auth/login", json={"email": "boss@example.com", "password": "password123"}).json()
    again = client.post(f"{API}/auth/mfa/resend", json={"mfa_token": first["mfa_token"]}).json()
    assert again["dev_code"]
    if again["dev_code"] != first["dev_code"]:
        assert client.post(f"{API}/auth/mfa/verify", json={"mfa_token": first["mfa_token"], "code": first["dev_code"]}).status_code == 400
    done = client.post(f"{API}/auth/mfa/verify", json={"mfa_token": first["mfa_token"], "code": again["dev_code"]})
    assert done.status_code == 200 and done.json()["token"]


def test_admin_code_cannot_be_requested_without_the_password_step(client, h):
    h.make_user("boss@example.com", role="admin")
    assert client.post(f"{API}/auth/mfa/resend", json={"mfa_token": "not-a-token"}).status_code == 401


def test_admin_token_without_aal2_is_rejected(client, h):
    from app.security import create_token

    admin = h.make_user("boss@example.com", role="admin")
    weak = create_token(str(admin.id), role="admin", aal=1)
    assert client.get(f"{API}/admin/users", headers={"Authorization": f"Bearer {weak}"}).status_code == 403


def test_two_admins_and_permission_changes_are_logged(client, h):
    h.make_user("a1@example.com", role="admin")
    h.make_user("a2@example.com", role="admin")
    target = h.make_user("rep@example.com")
    headers = h.login("a1@example.com")
    assert h.login("a2@example.com")
    res = client.post(
        f"{API}/admin/users/{target.id}/permissions",
        json={"permission": "hall_rep", "granted": True, "reason": "Hall rep for MTH"},
        headers=headers,
    )
    assert res.status_code == 200 and res.json()["permissions"] == ["hall_rep"]
    log = h.db.query(ActivityLog).one()
    assert (log.action, log.target_id, log.reason) == ("permission.granted", str(target.id), "Hall rep for MTH")
    assert log.actor_id is not None and log.created_at is not None
    assert h.db.query(UserPermission).count() == 1


def test_admin_action_requires_a_reason(client, h):
    h.make_user("a1@example.com", role="admin")
    target = h.make_user("u@example.com")
    headers = h.login("a1@example.com")
    res = client.post(f"{API}/admin/users/{target.id}/status", json={"status": "suspended", "reason": ""}, headers=headers)
    assert res.status_code == 422


def test_add_on_holder_cannot_see_admin(client, h):
    user = h.make_user("ver@example.com")
    h.db.add(UserPermission(user_id=user.id, permission="verifier"))
    h.db.commit()
    assert client.get(f"{API}/admin/users", headers=h.login("ver@example.com")).status_code == 403


def test_suspended_user_cannot_use_old_token(client, h):
    h.make_user("a1@example.com", role="admin")
    target = h.make_user("u@example.com")
    user_headers = h.login("u@example.com")
    assert client.get(f"{API}/me", headers=user_headers).status_code == 200
    client.post(
        f"{API}/admin/users/{target.id}/status", json={"status": "suspended", "reason": "Spam listings"}, headers=h.login("a1@example.com")
    )
    assert client.get(f"{API}/me", headers=user_headers).status_code == 401


def test_account_deletion_anonymises(client, h):
    h.make_user("gone@example.com")
    headers = h.login("gone@example.com")
    assert client.delete(f"{API}/me", headers=headers).status_code == 204
    assert client.get(f"{API}/me", headers=headers).status_code == 401
    assert client.post(f"{API}/auth/login", json={"email": "gone@example.com", "password": "password123"}).status_code == 401


def test_password_reset_works_once(client):
    signup(client)
    token = client.post(f"{API}/auth/forgot", json={"email": "ada@example.com"}).json()["dev_token"]
    assert client.post(f"{API}/auth/reset", json={"token": token, "new_password": "brand-new-pass"}).status_code == 204
    assert client.post(f"{API}/auth/login", json={"email": "ada@example.com", "password": "brand-new-pass"}).status_code == 200
    assert client.post(f"{API}/auth/reset", json={"token": token, "new_password": "another-pass1"}).status_code == 400


def test_forgot_does_not_reveal_unknown_emails(client):
    res = client.post(f"{API}/auth/forgot", json={"email": "ghost@example.com"})
    assert res.status_code == 200 and res.json()["dev_token"] is None
