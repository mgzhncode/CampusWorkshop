from datetime import datetime, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Registration, User, Workshop
from app.schemas.workshop import WorkshopOut


def _booked_subquery():
    return (
        select(func.count())
        .where(Registration.workshop_id == Workshop.id, Registration.status == "confirmed")
        .correlate(Workshop)
        .scalar_subquery()
    )


def to_out(w: Workshop, booked: int) -> WorkshopOut:
    return WorkshopOut(
        id=w.id,
        title=w.title,
        description=w.description,
        location=w.location,
        starts_at=w.starts_at,
        ends_at=w.ends_at,
        capacity=w.capacity,
        created_by=w.created_by,
        created_at=w.created_at,
        booked=booked,
        available=max(0, w.capacity - booked),
        is_full=booked >= w.capacity,
    )


def count_confirmed(db: Session, workshop_id: int) -> int:
    return db.scalar(
        select(func.count()).where(Registration.workshop_id == workshop_id, Registration.status == "confirmed")
    ) or 0


def list_workshops(db: Session, q: str | None, upcoming: bool, available: bool) -> list[WorkshopOut]:
    stmt = select(Workshop, _booked_subquery().label("booked")).order_by(Workshop.starts_at, Workshop.id)
    if q:
        stmt = stmt.where(
            Workshop.title.icontains(q, autoescape=True)
            | Workshop.description.icontains(q, autoescape=True)
            | Workshop.location.icontains(q, autoescape=True)
        )
    if upcoming:
        stmt = stmt.where(Workshop.starts_at >= datetime.now(timezone.utc))
    rows = [to_out(w, booked) for w, booked in db.execute(stmt)]
    return [r for r in rows if not r.is_full] if available else rows


def get_workshop(db: Session, workshop_id: int) -> WorkshopOut:
    row = db.execute(
        select(Workshop, _booked_subquery().label("booked")).where(Workshop.id == workshop_id)
    ).first()
    if row is None:
        raise AppError(404, "Workshop not found")
    return to_out(*row)


def create_workshop(db: Session, data: dict, admin: User) -> WorkshopOut:
    w = Workshop(**data, created_by=admin.id)
    db.add(w)
    db.commit()
    return get_workshop(db, w.id)


def update_workshop(db: Session, workshop_id: int, changes: dict) -> WorkshopOut:
    if not changes:
        raise AppError(400, "No fields to update")
    # Row lock: serialises with concurrent bookings of this workshop.
    w = db.scalar(select(Workshop).where(Workshop.id == workshop_id).with_for_update())
    if w is None:
        raise AppError(404, "Workshop not found")

    booked = count_confirmed(db, workshop_id)
    if "capacity" in changes and changes["capacity"] < booked:
        raise AppError(409, f"Cannot set capacity below current bookings ({booked})")

    new_start = changes.get("starts_at", w.starts_at)
    new_end = changes.get("ends_at", w.ends_at)
    if new_end <= new_start:
        raise AppError(422, "ends_at must be after starts_at")

    if ("starts_at" in changes or "ends_at" in changes) and booked:
        participants = select(Registration.user_id).where(
            Registration.workshop_id == workshop_id, Registration.status == "confirmed"
        )
        clash = db.scalar(
            select(Registration.id)
            .join(Workshop, Workshop.id == Registration.workshop_id)
            .where(
                Registration.status == "confirmed",
                Registration.workshop_id != workshop_id,
                Registration.user_id.in_(participants),
                Workshop.starts_at < new_end,
                Workshop.ends_at > new_start,
            )
            .limit(1)
        )
        if clash:
            raise AppError(409, "New time overlaps with another booking of a registered participant")

    for key, value in changes.items():
        setattr(w, key, value)
    db.commit()
    return get_workshop(db, workshop_id)


def delete_workshop(db: Session, workshop_id: int) -> None:
    # Registrations are removed by the ON DELETE CASCADE foreign key.
    result = db.execute(delete(Workshop).where(Workshop.id == workshop_id))
    db.commit()
    if result.rowcount == 0:
        raise AppError(404, "Workshop not found")


def list_participants(db: Session, workshop_id: int) -> list[dict]:
    if db.get(Workshop, workshop_id) is None:
        raise AppError(404, "Workshop not found")
    rows = db.execute(
        select(
            Registration.id.label("booking_id"),
            User.id.label("user_id"),
            User.name,
            User.email,
            Registration.created_at.label("booked_at"),
        )
        .join(User, User.id == Registration.user_id)
        .where(Registration.workshop_id == workshop_id, Registration.status == "confirmed")
        .order_by(Registration.created_at, Registration.id)
    )
    return [dict(r._mapping) for r in rows]
