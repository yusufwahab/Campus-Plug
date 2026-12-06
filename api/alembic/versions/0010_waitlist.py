"""pre-launch waitlist

Revision ID: 0010
Revises: 0009
"""
import sqlalchemy as sa
from alembic import op

import app.db
from app.rls import enable_statements

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "waitlist",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=True),
        sa.Column("source", sa.String(length=60), nullable=True),
        sa.Column("created_at", app.db.UTCDateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    with op.batch_alter_table("waitlist", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_waitlist_created_at"), ["created_at"], unique=False)
    # Same rule as every other table (see 0008): row-level security on, nothing granted to the public roles.
    if op.get_bind().dialect.name == "postgresql":
        for statement in enable_statements(["waitlist"]):
            op.execute(statement)


def downgrade() -> None:
    op.drop_table("waitlist")
