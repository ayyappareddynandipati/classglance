"""The newest migration on a database that already holds data."""

import pickle
from pathlib import Path

import numpy as np
import pytest
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from alembic import command
from app.services.embeddings import decode_embedding

BACKEND_DIR = Path(__file__).resolve().parents[1]
BEFORE = "c1d2e3f4a5b6"
CURRENT_PICKLE = pickle.dumps({"model": "sface-2021dec", "vector": [3.0, 4.0]})
OLD_MODEL_PICKLE = pickle.dumps([0.1] * 128)


class Harmful:
    """Unpickling this calls open(), creating a file: proof that code ran."""

    def __init__(self, path):
        self.path = path

    def __reduce__(self):
        return (open, (self.path, "w"))


@pytest.fixture()
def migrated(tmp_path):
    url = f"sqlite:///{(tmp_path / 'old.db').as_posix()}"
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, BEFORE)
    engine = create_engine(url)
    harmful = pickle.dumps(Harmful(str(tmp_path / "ran.txt")))
    with engine.begin() as db:
        db.execute(text("INSERT INTO students (id, name, roll_number) VALUES (1, 'A', 'R1'), (2, 'B', 'R2')"))
        db.execute(
            text(
                "INSERT INTO attendance_logs (id, student_id, session_id, status) VALUES "
                "(1, 1, 's1', 'Late'), (2, 1, 's1', 'Present'), (3, 2, 's1', 'Present'), (4, 1, 's2', 'Present')"
            )
        )
        for blob in (CURRENT_PICKLE, OLD_MODEL_PICKLE, harmful, None):
            db.execute(text("INSERT INTO embeddings (student_id, embedding_vector) VALUES (1, :blob)"), {"blob": blob})
    command.upgrade(cfg, "head")
    yield engine, cfg, tmp_path
    engine.dispose()


def blobs(engine):
    with engine.connect() as db:
        return [row[0] for row in db.execute(text("SELECT embedding_vector FROM embeddings ORDER BY id"))]


def test_duplicates_are_removed_keeping_the_row_teachers_corrected(migrated):
    engine, _, _ = migrated
    with engine.connect() as db:
        rows = db.execute(text("SELECT id, status FROM attendance_logs ORDER BY id")).all()
        assert [tuple(r) for r in rows] == [(1, "Late"), (3, "Present"), (4, "Present")]
    with pytest.raises(IntegrityError), engine.begin() as db:
        db.execute(text("INSERT INTO attendance_logs (student_id, session_id, status) VALUES (1, 's1', 'Present')"))


def test_enrolled_faces_keep_working_and_no_stored_code_runs(migrated):
    engine, _, tmp_path = migrated
    current, old_model, harmful, empty = blobs(engine)
    np.testing.assert_allclose(decode_embedding(current), [0.6, 0.8], rtol=1e-6)
    assert old_model == OLD_MODEL_PICKLE, "faces from the old model are left alone"
    assert decode_embedding(harmful) is None
    assert empty is None
    assert not (tmp_path / "ran.txt").exists()


def test_the_migration_can_be_undone(migrated):
    engine, cfg, _ = migrated
    command.downgrade(cfg, BEFORE)
    restored = pickle.loads(blobs(engine)[0])
    assert restored == {"model": "sface-2021dec", "vector": [3.0, 4.0]}
