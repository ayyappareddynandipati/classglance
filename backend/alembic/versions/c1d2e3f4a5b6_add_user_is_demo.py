"""add users.is_demo for read-only demo accounts

Revision ID: c1d2e3f4a5b6
Revises: b4f9c12e7a01
Create Date: 2026-12-20
"""

import sqlalchemy as sa

from alembic import op

revision = "c1d2e3f4a5b6"
down_revision = "b4f9c12e7a01"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("is_demo", sa.Integer(), nullable=False, server_default="0"))


def downgrade():
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("is_demo")
