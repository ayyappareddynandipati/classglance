from app.core import database


def test_defaults_to_local_sqlite(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert database.get_database_url().startswith("sqlite:///")


def test_postgres_urls_use_psycopg_driver(monkeypatch):
    for given in ("postgres://u:p@host/db?sslmode=require", "postgresql://u:p@host/db?sslmode=require"):
        monkeypatch.setenv("DATABASE_URL", given)
        assert database.get_database_url() == "postgresql+psycopg://u:p@host/db?sslmode=require"
