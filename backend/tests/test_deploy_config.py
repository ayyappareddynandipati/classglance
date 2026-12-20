"""Settings that free hosting (Neon or Supabase Postgres behind Render) depends on."""

from app.core.database import engine_options, get_database_url


def test_postgres_urls_use_psycopg3(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgres://u:p@db.example.com:6543/postgres?sslmode=require")
    assert get_database_url() == "postgresql+psycopg://u:p@db.example.com:6543/postgres?sslmode=require"


def test_postgres_engine_works_behind_connection_poolers():
    # Supabase's pooler (PgBouncer, transaction mode) breaks server-side prepared statements.
    opts = engine_options("postgresql+psycopg://u:p@db.example.com:6543/postgres")
    assert opts["connect_args"]["prepare_threshold"] is None
    assert opts["pool_pre_ping"] is True


def test_sqlite_engine_options():
    assert engine_options("sqlite:///x.db") == {"connect_args": {"check_same_thread": False}}
