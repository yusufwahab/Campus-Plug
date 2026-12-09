"""Reference data: campuses, locations and categories. Needed in every environment (including production)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.catalogue import Category
from app.models.identity import Campus, Department, Location

UNILAG_LOCATIONS = [
    ("Madam Tinubu Hall (MTH)", "hall"),
    ("Makama Bida", "hall"),
    ("Fagunwa", "hall"),
    ("Eni-Njoku", "hall"),
    ("Sodehinde", "hall"),
    ("Femi Gbajabiamila", "hall"),
    ("El-Kanemi", "hall"),
    ("Saburi Biobaku", "hall"),
    ("Kofo Ademola", "hall"),
    ("Queen Amina", "hall"),
    ("Honours", "hall"),
    ("UNILAG Women Society (ULWS) Female Hostel", "hall"),
    ("King Jaja", "hall"),
    ("Mariere", "hall"),
    ("Queen Moremi", "hall"),
    ("On Campus", "area"),
    ("Off Campus", "area"),
]

# Faculties on the main Akoka campus, plus the College of Medicine at Idi-Araba. Admins can rename, add or hide them.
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

# Where students who do not live in a hostel stay: neighbourhoods close to the campus. kind "district" (the column is 10 characters).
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

# Starter list of departments per faculty. Admins can add, rename or hide them under Campuses; the seed never overwrites those edits.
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

CATEGORIES = [
    ("food", "Food", "peach"),
    ("fashion", "Fashion", "lilac"),
    ("beauty", "Beauty", "butter"),
    ("gadgets", "Gadgets", "sky"),
    ("services", "Services", "mint"),
    ("accessories", "Accessories", "peach"),
    ("academic", "Academic", "sky"),
    ("others", "Others", "lilac"),
]


def seed_reference(db: Session) -> None:
    """Idempotent: safe to run on every deploy. Admin edits are never overwritten."""
    campus = db.scalar(select(Campus).where(Campus.slug == "unilag"))
    if campus is None:
        campus = Campus(slug="unilag", name="University of Lagos (UNILAG)", enabled=True)
        db.add(campus)
        db.flush()
        for name, kind in UNILAG_LOCATIONS:
            db.add(Location(campus_id=campus.id, name=name, kind=kind))
        for name in UNILAG_FACULTIES:
            db.add(Location(campus_id=campus.id, name=name, kind="faculty"))
        for name in UNILAG_NEIGHBOURHOODS:
            db.add(Location(campus_id=campus.id, name=name, kind="district"))
        db.flush()
        faculties = {f.name: f.id for f in db.scalars(select(Location).where(Location.campus_id == campus.id, Location.kind == "faculty"))}
        for faculty, names in UNILAG_DEPARTMENTS.items():
            for name in names:
                db.add(Department(faculty_id=faculties[faculty], name=name))
    if db.scalar(select(Category.id).limit(1)) is None:
        for position, (slug, name, tint) in enumerate(CATEGORIES):
            db.add(Category(slug=slug, name=name, tint=tint, position=position))
    db.commit()
