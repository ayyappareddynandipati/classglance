"""add section branch and section_code

Revision ID: a7c4e8d291b3
Revises: 0224fc1c54ec
Create Date: 2026-12-19 19:40:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a7c4e8d291b3"
down_revision: Union[str, Sequence[str], None] = "0224fc1c54ec"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("sections", schema=None) as batch_op:
        batch_op.add_column(sa.Column("branch", sa.String(), nullable=True))
        batch_op.add_column(sa.Column("section_code", sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("sections", schema=None) as batch_op:
        batch_op.drop_column("section_code")
        batch_op.drop_column("branch")
