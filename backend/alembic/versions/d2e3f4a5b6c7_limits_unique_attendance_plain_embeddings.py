"""login limits, one attendance row per student and session, embeddings without pickle

Revision ID: d2e3f4a5b6c7
Revises: c1d2e3f4a5b6
Create Date: 2026-12-22
"""

import io
import pickle

import numpy as np
import sqlalchemy as sa

from alembic import op

revision = "d2e3f4a5b6c7"
down_revision = "c1d2e3f4a5b6"
branch_labels = None
depends_on = None

MODEL = "sface-2021dec"
PREFIX = f"{MODEL}\0".encode()

embeddings = sa.table("embeddings", sa.column("id", sa.Integer), sa.column("embedding_vector", sa.LargeBinary))


class PlainDataUnpickler(pickle.Unpickler):
    """Reads only plain dicts, lists, text and numbers. Anything that could run code is refused."""

    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"{module}.{name} is not allowed")


def to_plain_bytes(blob):
    """The new format for a pickled embedding of the current model, or None to leave it alone."""
    try:
        data = PlainDataUnpickler(io.BytesIO(blob)).load()
        if data["model"] != MODEL:
            return None
        return PREFIX + np.asarray(data["vector"], dtype="<f4").tobytes()
    except Exception:  # an older model's bare list, or damaged data
        return None


def to_pickle(blob):
    if not blob.startswith(PREFIX):
        return None
    vector = np.frombuffer(blob[len(PREFIX) :], dtype="<f4")
    return pickle.dumps({"model": MODEL, "vector": vector.tolist()})


def convert_embeddings(convert):
    db = op.get_bind()
    for embedding_id in db.execute(sa.select(embeddings.c.id)).scalars().all():
        row = embeddings.c.id == embedding_id
        blob = db.execute(sa.select(embeddings.c.embedding_vector).where(row)).scalar()
        converted = convert(bytes(blob)) if blob else None
        if converted is not None:
            db.execute(embeddings.update().where(row).values(embedding_vector=converted))


def upgrade():
    op.create_table(
        "auth_attempts",
        sa.Column("key", sa.String(), primary_key=True),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_auth_attempts_expires_at", "auth_attempts", ["expires_at"])

    # Keep the first row of each student and session: it is the one manual corrections were saved to.
    removed = op.get_bind().execute(
        sa.text(
            "DELETE FROM attendance_logs WHERE student_id IS NOT NULL AND session_id IS NOT NULL "
            "AND id NOT IN (SELECT MIN(id) FROM attendance_logs GROUP BY student_id, session_id)"
        )
    )
    print(f"Removed {removed.rowcount} duplicate attendance rows")
    with op.batch_alter_table("attendance_logs") as batch_op:
        batch_op.create_unique_constraint("uq_attendance_student_session", ["student_id", "session_id"])

    convert_embeddings(to_plain_bytes)


def downgrade():
    convert_embeddings(to_pickle)
    with op.batch_alter_table("attendance_logs") as batch_op:
        batch_op.drop_constraint("uq_attendance_student_session", type_="unique")
    op.drop_index("ix_auth_attempts_expires_at", table_name="auth_attempts")
    op.drop_table("auth_attempts")
