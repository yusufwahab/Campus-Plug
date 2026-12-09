"""where a person stays: hostel or not, a typed 'other' place, and neighbourhoods near UNILAG

Revision ID: 0013
Revises: 0012
"""

import sqlalchemy as sa

from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None

# Copied, not imported, so this migration stays the same if the seed list changes later.
UNILAG_NEIGHBOURHOODS = [
    "Akoka",
    "Abule-Oja",
    "Iwaya",
    "Onike",
    "Yaba",
    "Bariga",
    "Shomolu",
    "Makoko",
    "Ebute-Metta",
    "Jibowu",
    "Surulere",
]

locations = sa.table("locations", sa.column("campus_id", sa.Integer), sa.column("name", sa.String), sa.column("kind", sa.String), sa.column("enabled", sa.Boolean))


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("stay_type", sa.String(length=12), nullable=True))
        batch_op.add_column(sa.Column("location_other", sa.String(length=120), nullable=False, server_default=""))

    bind = op.get_bind()
    campus_id = bind.execute(sa.text("SELECT id FROM campuses WHERE slug = 'unilag'")).scalar()
    if campus_id is None:
        return  # a fresh database: seed_reference adds the neighbourhoods with the campus
    has_any = bind.execute(sa.text("SELECT 1 FROM locations WHERE campus_id = :c AND kind = 'district' LIMIT 1"), {"c": campus_id}).scalar()
    if has_any:
        return
    op.bulk_insert(locations, [{"campus_id": campus_id, "name": name, "kind": "district", "enabled": True} for name in UNILAG_NEIGHBOURHOODS])


def downgrade() -> None:
    # Shops or listings may point at a neighbourhood, so they are hidden rather than deleted.
    op.execute("UPDATE locations SET enabled = false WHERE kind = 'district'")
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("location_other")
        batch_op.drop_column("stay_type")
