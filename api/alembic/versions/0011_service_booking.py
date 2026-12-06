"""service booking: weekly hours, capacity, places, booking place, reschedule and reminders

Revision ID: 0011
Revises: 0010
"""
import sqlalchemy as sa
from alembic import op

import app.db

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("listings", schema=None) as batch_op:
        batch_op.add_column(sa.Column("hours", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("capacity", sa.Integer(), nullable=False, server_default="1"))
        batch_op.add_column(sa.Column("places", sa.JSON(), nullable=True))
    with op.batch_alter_table("orders", schema=None) as batch_op:
        batch_op.add_column(sa.Column("booking_place", sa.String(length=10), nullable=True))
        batch_op.add_column(sa.Column("booking_place_note", sa.String(length=120), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("proposed_booking_at", app.db.UTCDateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("proposed_by_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("reminders_sent", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("orders", schema=None) as batch_op:
        for name in ("reminders_sent", "proposed_by_id", "proposed_booking_at", "booking_place_note", "booking_place"):
            batch_op.drop_column(name)
    with op.batch_alter_table("listings", schema=None) as batch_op:
        for name in ("places", "capacity", "hours"):
            batch_op.drop_column(name)
