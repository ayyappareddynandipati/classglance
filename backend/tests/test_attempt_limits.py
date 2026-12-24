"""Limits on guessing passwords and one-time codes."""

from datetime import timedelta

import pytest

from app.api import auth
from app.models.models import User
from tests.conftest import login, make_user


@pytest.fixture()
def student(db):
    user = make_user(db, "S1", "right-pass", "student")
    user.email = "s1@example.com"
    db.commit()
    return user


@pytest.fixture()
def sent(monkeypatch):
    codes = []
    monkeypatch.setattr(auth, "send_password_reset_otp_email", lambda to, username, otp: codes.append(otp))
    return codes


def login_from(client, ip, password, username="S1"):
    return client.post(
        "/auth/token", data={"username": username, "password": password}, headers={"X-Forwarded-For": ip}
    )


def ask_for_code(client):
    return client.post("/auth/request-otp", json={"username": "S1", "email": "s1@example.com"})


def reset(client, otp, password="new-pass-1"):
    return client.post("/auth/reset-password-otp", json={"username": "S1", "otp": otp, "new_password": password})


def wrong(otp):
    return f"{(int(otp) + 1) % 1_000_000:06d}"


def skip_ahead(monkeypatch, minutes):
    from app.models import models
    from app.services import attempt_limit

    later = models.now_ist() + timedelta(minutes=minutes)
    monkeypatch.setattr(attempt_limit, "now_ist", lambda: later)


def test_login_is_blocked_after_ten_wrong_passwords(client, student, monkeypatch):
    for _ in range(10):
        assert login(client, "S1", "wrong").status_code == 401
    blocked = login(client, "S1", "right-pass")
    assert blocked.status_code == 429
    assert "15 minutes" in blocked.json()["detail"]

    skip_ahead(monkeypatch, 16)
    assert login(client, "S1", "right-pass").status_code == 200


def test_the_right_password_clears_the_count(client, student):
    for _ in range(3):
        for _ in range(9):
            assert login(client, "S1", "wrong").status_code == 401
        assert login(client, "S1", "right-pass").status_code == 200


def test_a_block_covers_one_account_and_one_network_address(client, db, student):
    make_user(db, "S2", "other-pass", "student")
    for _ in range(11):
        login_from(client, "1.1.1.1", "wrong")
    assert login_from(client, "1.1.1.1", "right-pass").status_code == 429
    assert login_from(client, "2.2.2.2", "right-pass").status_code == 200
    assert login_from(client, "1.1.1.1", "other-pass", username="S2").status_code == 200


def test_a_made_up_forwarded_address_does_not_get_around_the_block(client, student):
    """Only the last address is added by our host's proxy; a visitor can write the ones before it."""
    for i in range(11):
        login_from(client, f"9.9.9.{i}, 1.1.1.1", "wrong")
    assert login_from(client, "8.8.8.8, 1.1.1.1", "right-pass").status_code == 429


def test_unknown_usernames_are_blocked_the_same_way(client, db):
    statuses = [login(client, "nobody", "x").status_code for _ in range(11)]
    assert statuses == [401] * 10 + [429]


def test_a_code_stops_working_after_five_wrong_tries(client, student, sent):
    ask_for_code(client)
    for _ in range(5):
        assert reset(client, wrong(sent[0])).status_code == 400
    assert reset(client, sent[0]).status_code == 400

    # A new code works again.
    ask_for_code(client)
    assert reset(client, sent[1]).status_code == 200


def test_the_right_code_still_works_on_the_fifth_try(client, student, sent):
    ask_for_code(client)
    for _ in range(4):
        reset(client, wrong(sent[0]))
    assert reset(client, sent[0]).status_code == 200


def test_at_most_five_codes_an_hour_are_sent(client, student, sent, monkeypatch):
    replies = [ask_for_code(client) for _ in range(7)]
    assert len(sent) == 5
    # The reply never changes, so it does not reveal that the account exists.
    assert {(r.status_code, r.text) for r in replies} == {(200, replies[0].text)}
    # The last code sent must survive the refused requests.
    assert reset(client, sent[-1]).status_code == 200

    skip_ahead(monkeypatch, 61)
    ask_for_code(client)
    assert len(sent) == 6


def test_resetting_the_password_lifts_a_login_block(client, student, sent):
    for _ in range(11):
        login(client, "S1", "wrong")
    ask_for_code(client)
    assert reset(client, sent[0], "brand-new-pass").status_code == 200
    assert login(client, "S1", "brand-new-pass").status_code == 200


def test_attempts_hold_no_username_or_address(client, db, student):
    from app.models.models import AuthAttempt

    login_from(client, "1.2.3.4", "wrong")
    (row,) = db.query(AuthAttempt).all()
    assert "S1" not in row.key and "1.2.3.4" not in row.key
    assert db.query(User).count() == 1
