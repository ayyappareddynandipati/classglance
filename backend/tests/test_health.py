"""Health checks for Render and the keep-alive ping."""

from sqlalchemy.exc import OperationalError

from app.core.database import get_db
from app.main import app


def test_health_is_fast_and_never_touches_the_database(client, monkeypatch):
    def no_db():
        raise AssertionError("/health must not open a database session")
        yield  # pragma: no cover

    monkeypatch.setitem(app.dependency_overrides, get_db, no_db)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_health_db_runs_a_query(client):
    res = client.get("/health/db")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "ok"}


def test_health_db_reports_503_when_the_database_is_down(client, monkeypatch):
    class BrokenSession:
        def execute(self, *a, **k):
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    def broken_db():
        yield BrokenSession()

    monkeypatch.setitem(app.dependency_overrides, get_db, broken_db)
    res = client.get("/health/db")
    assert res.status_code == 503
    assert res.json() == {"status": "error", "database": "unreachable"}
    assert "refused" not in res.text  # no connection details leak out
