"""faculties: a kind of location (added for UNILAG) and each user's faculty

Revision ID: 0012
Revises: 0011
"""

import sqlalchemy as sa

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None

# Copied, not imported, so this migration stays the same if the seed list changes later.
UNILAG_FACULTIES = [
    "Faculty of Arts",
    "Faculty of Education",
    "Faculty of Engineering",
    "Faculty of Environmental Sciences",
    "Faculty of Law",
    "Faculty of Management Sciences",
    "Faculty of Pharmacy",
    "Faculty of Science",
    "Faculty of Social Sciences",
    "College of Medicine (Idi-Araba)",
]

locations = sa.table(
    "locations",
    sa.column("campus_id", sa.Integer),
    sa.column("name", sa.String),
    sa.column("kind", sa.String),
    sa.column("enabled", sa.Boolean),
)


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("faculty_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key("fk_users_faculty_id_locations", "locations", ["faculty_id"], ["id"])

    bind = op.get_bind()
    campus_id = bind.execute(sa.text("SELECT id FROM campuses WHERE slug = 'unilag'")).scalar()
    if campus_id is None:
        return  # a fresh database: seed_reference adds the faculties with the campus
    has_any = bind.execute(sa.text("SELECT 1 FROM locations WHERE campus_id = :c AND kind = 'faculty' LIMIT 1"), {"c": campus_id}).scalar()
    if has_any:
        return
    op.bulk_insert(locations, [{"campus_id": campus_id, "name": name, "kind": "faculty", "enabled": True} for name in UNILAG_FACULTIES])


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_constraint("fk_users_faculty_id_locations", type_="foreignkey")
        batch_op.drop_column("faculty_id")
    # Listings or shops may point at a faculty, so they are hidden rather than deleted.
    op.execute("UPDATE locations SET enabled = false WHERE kind = 'faculty'")
