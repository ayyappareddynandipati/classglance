"""A hosted deployment (Postgres DATABASE_URL) must not run on built-in development secrets."""

import pytest

from app.core.config import DEV_SECRET_KEY, check_hosted_secrets, is_hosted
from app.create_initial_data import DEFAULT_DEV_PASSWORD, admin_password

PG = "postgresql://u:p@ep-x.neon.tech/neondb?sslmode=require"


def test_local_sqlite_is_not_hosted():
    assert is_hosted({}) is False
    assert is_hosted({"DATABASE_URL": "sqlite:///x.db"}) is False
    assert is_hosted({"DATABASE_URL": PG}) is True


def test_local_development_may_use_the_dev_secret():
    check_hosted_secrets({})  # no error


@pytest.mark.parametrize("secret", [None, "", "   ", DEV_SECRET_KEY])
def test_hosted_refuses_missing_or_default_secret_key(secret):
    env = {"DATABASE_URL": PG}
    if secret is not None:
        env["SECRET_KEY"] = secret
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        check_hosted_secrets(env)


def test_hosted_accepts_a_real_secret_key():
    check_hosted_secrets({"DATABASE_URL": PG, "SECRET_KEY": "x" * 40})


def test_local_admin_falls_back_to_dev_password():
    assert admin_password({}) == DEFAULT_DEV_PASSWORD


@pytest.mark.parametrize("password", [None, "", DEFAULT_DEV_PASSWORD])
def test_hosted_refuses_missing_or_default_admin_password(password):
    env = {"DATABASE_URL": PG}
    if password is not None:
        env["ADMIN_PASSWORD"] = password
    with pytest.raises(RuntimeError, match="ADMIN_PASSWORD"):
        admin_password(env)


def test_hosted_uses_the_given_admin_password():
    assert admin_password({"DATABASE_URL": PG, "ADMIN_PASSWORD": "Str0ng-Pass!"}) == "Str0ng-Pass!"
