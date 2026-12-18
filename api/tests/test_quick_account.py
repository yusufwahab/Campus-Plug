from app.models.identity import User

API = "/api/v1"


def start(client, **over):
    body = {"email": "Ada@Example.com", "full_name": "Ada Obi", "phone": "08031234567"}
    return client.post(f"{API}/auth/code/start", json={**body, **over})


def verify(client, email, code):
    return client.post(f"{API}/auth/code/verify", json={"email": email, "code": code})


def test_new_buyer_gets_an_account_with_just_a_code(client, db):
    res = start(client)
    assert res.status_code == 200
    code = res.json()["dev_code"]
    token = verify(client, "ada@example.com", code).json()["token"]
    me = client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["full_name"] == "Ada Obi" and me["email_verified"] is True and me["has_password"] is False
    assert me["phone"] == "+2348031234567" and me["role"] == "buyer"


def test_new_email_needs_a_name(client):
    assert start(client, full_name=None).status_code == 422


def test_existing_user_can_sign_in_with_a_code_and_their_name_is_kept(client, h):
    h.make_user("bisi@example.com", full_name="Bisi Ade")
    code = start(client, email="bisi@example.com", full_name="Someone Else").json()["dev_code"]
    assert verify(client, "bisi@example.com", code).status_code == 200
    assert h.db.query(User).filter_by(email="bisi@example.com").one().full_name == "Bisi Ade"


def test_wrong_code_and_admins_are_refused(client, h):
    start(client)
    assert verify(client, "ada@example.com", "000000").status_code == 400
    h.make_user("boss@example.com", role="admin")
    res = start(client, email="boss@example.com")
    assert res.status_code == 200 and res.json()["dev_code"] is None  # nothing is sent to admins
    assert verify(client, "boss@example.com", "123456").status_code == 400


def test_quick_account_can_set_a_password_without_a_current_one(client):
    code = start(client).json()["dev_code"]
    headers = {"Authorization": f"Bearer {verify(client, 'ada@example.com', code).json()['token']}"}
    assert client.post(f"{API}/me/password", json={"new_password": "a-new-password"}, headers=headers).status_code == 204
    assert client.post(f"{API}/auth/login", json={"email": "ada@example.com", "password": "a-new-password"}).status_code == 200


def test_summary_counts_start_at_zero(client, h):
    h.make_user("cy@example.com")
    res = client.get(f"{API}/me/summary", headers=h.login("cy@example.com"))
    assert res.json() == {"active_orders": 0, "unread_messages": 0, "unread_notifications": 0}


def test_a_phone_number_is_required_to_create_an_account(client):
    body = {"email": "new@example.com", "full_name": "New Person"}
    assert client.post(f"{API}/auth/code/start", json=body).status_code == 422
    # any usual way of writing a number is fine, including the 091 range
    for i, phone in enumerate(["0912 345 6789", "+234 912 345 6789", "+234 0912-345-6789"]):
        res = client.post(f"{API}/auth/code/start", json={**body, "email": f"n{i}@example.com", "phone": phone})
        assert res.status_code == 200, phone

