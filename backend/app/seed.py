"""Demo data: `python -m app.seed` (idempotent). Demonstration data only - no real personal info."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Registration, User, Workshop
from app.security import hash_password

USERS = [
    ("Admin", "admin@campus.edu", "admin123", "admin"),
    ("Student Demo", "student@campus.edu", "student123", "student"),
    ("Student Two", "student2@campus.edu", "student123", "student"),
]


def run() -> None:
    with SessionLocal() as db:
        for name, email, password, role in USERS:
            if not db.scalar(select(User.id).where(User.email == email)):
                db.add(User(name=name, email=email, password_hash=hash_password(password), role=role))
        db.commit()

        if db.scalar(select(func.count()).select_from(Workshop)) == 0:
            admin = db.scalar(select(User).where(User.email == "admin@campus.edu"))
            base = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(days=2)
            h = timedelta(hours=1)
            demo = [
                # title, description, location, start, duration, capacity
                ("Intro to Git & GitHub", "Branches, PRs and team workflow.", "Room 101", base, 2 * h, 20),
                # starts exactly when the previous one ends -> back-to-back booking is allowed
                ("Figma for Beginners", "UI design basics.", "Room 204", base + 2 * h, 2 * h, 15),
                # overlaps with "Figma for Beginners" -> cannot be booked together
                ("Public Speaking 101", "Pitch your idea with confidence.", "Auditorium", base + 3 * h, 2 * h, 40),
                ("Intro to Docker", "Containers for developers.", "Lab 3", base + timedelta(days=2), 3 * h, 2),
            ]
            for title, desc, loc, start, dur, cap in demo:
                db.add(Workshop(title=title, description=desc, location=loc, starts_at=start,
                                ends_at=start + dur, capacity=cap, created_by=admin.id))
            db.commit()

            # one existing registration so the participants list is not empty
            student = db.scalar(select(User).where(User.email == "student@campus.edu"))
            first = db.scalar(select(Workshop).order_by(Workshop.starts_at))
            db.add(Registration(user_id=student.id, workshop_id=first.id))
            db.commit()
    print("Seeded. admin@campus.edu / admin123, student@campus.edu / student123, student2@campus.edu / student123")


if __name__ == "__main__":
    run()
