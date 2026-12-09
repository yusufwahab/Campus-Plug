"""departments inside faculties, and each person's optional department

Revision ID: 0015
Revises: 0014
"""

import sqlalchemy as sa

from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None

# Copied, not imported, so this migration stays the same if the seed list changes later.
UNILAG_DEPARTMENTS = {
    "Faculty of Arts": [
        "Christian Studies",
        "Creative Arts",
        "English",
        "European Languages",
        "History and Strategic Studies",
        "Islamic Studies",
        "Linguistics, African and Asian Studies",
        "Philosophy",
    ],
    "Faculty of Education": [
        "Adult Education",
        "Arts and Social Sciences Education",
        "Educational Administration",
        "Educational Foundations",
        "Human Kinetics and Health Education",
        "Science and Technology Education",
    ],
    "Faculty of Engineering": [
        "Chemical and Petroleum Engineering",
        "Civil and Environmental Engineering",
        "Electrical and Electronics Engineering",
        "Mechanical Engineering",
        "Metallurgical and Materials Engineering",
        "Systems Engineering",
    ],
    "Faculty of Environmental Sciences": [
        "Architecture",
        "Building",
        "Estate Management",
        "Quantity Surveying",
        "Surveying and Geoinformatics",
        "Urban and Regional Planning",
    ],
    "Faculty of Law": [
        "Business Law",
        "Jurisprudence and International Law",
        "Private and Property Law",
        "Public Law",
    ],
    "Faculty of Management Sciences": [
        "Accounting",
        "Actuarial Science",
        "Business Administration",
        "Finance",
        "Industrial Relations and Personnel Management",
        "Marketing",
    ],
    "Faculty of Pharmacy": [
        "Clinical Pharmacy",
        "Pharmaceutical Chemistry",
        "Pharmaceutical Microbiology",
        "Pharmaceutical Technology",
        "Pharmacognosy",
        "Pharmacology",
    ],
    "Faculty of Science": [
        "Biochemistry",
        "Botany",
        "Cell Biology and Genetics",
        "Chemistry",
        "Computer Sciences",
        "Geosciences",
        "Marine Sciences",
        "Mathematics",
        "Physics",
        "Zoology",
    ],
    "Faculty of Social Sciences": [
        "Economics",
        "Geography",
        "Mass Communication",
        "Political Science",
        "Psychology",
        "Social Work",
        "Sociology",
    ],
    "College of Medicine (Idi-Araba)": [
        "Anatomy",
        "Dentistry",
        "Medical Laboratory Science",
        "Medicine and Surgery",
        "Nursing Science",
        "Physiology",
        "Physiotherapy",
        "Radiography",
    ],
}


def upgrade() -> None:
    op.create_table(
        "departments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("faculty_id", sa.Integer(), sa.ForeignKey("locations.id"), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
    )
    op.create_index("ix_departments_faculty_id", "departments", ["faculty_id"])
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("department_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("department_other", sa.String(length=120), nullable=False, server_default=""))
        batch_op.create_foreign_key("fk_users_department_id_departments", "departments", ["department_id"], ["id"])

    bind = op.get_bind()
    campus_id = bind.execute(sa.text("SELECT id FROM campuses WHERE slug = 'unilag'")).scalar()
    if campus_id is None:
        return  # a fresh database: seed_reference adds the departments with the campus
    departments = sa.table("departments", sa.column("faculty_id", sa.Integer), sa.column("name", sa.String), sa.column("enabled", sa.Boolean))
    rows = []
    for faculty, names in UNILAG_DEPARTMENTS.items():
        faculty_id = bind.execute(
            sa.text("SELECT id FROM locations WHERE campus_id = :c AND kind = 'faculty' AND name = :n"), {"c": campus_id, "n": faculty}
        ).scalar()
        if faculty_id is not None:
            rows += [{"faculty_id": faculty_id, "name": name, "enabled": True} for name in names]
    if rows:
        op.bulk_insert(departments, rows)


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_constraint("fk_users_department_id_departments", type_="foreignkey")
        batch_op.drop_column("department_other")
        batch_op.drop_column("department_id")
    op.drop_index("ix_departments_faculty_id", table_name="departments")
    op.drop_table("departments")
