from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Registration, User, Workshop
from app.services.workshop_service import count_confirmed


def book(db: Session, user_id: int, workshop_id: int) -> Registration:
    """Register a user for a workshop.

    Concurrency: the user row is locked first, then the workshop row (always in this order,
    so no deadlocks). Capacity and overlap checks therefore run against a consistent state:
      * two users racing for the last seat are serialised by the workshop lock;
      * one user racing to book two overlapping workshops is serialised by the user lock.
    The partial unique index on registrations is the last line of defence against duplicates.
    """
    db.execute(select(User.id).where(User.id == user_id).with_for_update())
    w = db.scalar(select(Workshop).where(Workshop.id == workshop_id).with_for_update())
    if w is None:
        raise AppError(404, "Workshop not found")
    if w.starts_at <= datetime.now(timezone.utc):
        raise AppError(409, "Workshop already started")

    already = db.scalar(
        select(Registration.id).where(
            Registration.user_id == user_id,
            Registration.workshop_id == workshop_id,
            Registration.status == "confirmed",
        )
    )
    if already:
        raise AppError(409, "You already booked this workshop")

    if count_confirmed(db, workshop_id) >= w.capacity:
        raise AppError(409, "Workshop is full")

    # Overlap: [start, end) intervals intersect. Back-to-back workshops (end == start) are allowed.
    clash_title = db.scalar(
        select(Workshop.title)
        .join(Registration, Registration.workshop_id == Workshop.id)
        .where(
            Registration.user_id == user_id,
            Registration.status == "confirmed",
            Workshop.starts_at < w.ends_at,
            Workshop.ends_at > w.starts_at,
        )
        .limit(1)
    )
    if clash_title:
        raise AppError(409, f"Time overlaps with your booking: {clash_title}")

    reg = Registration(user_id=user_id, workshop_id=workshop_id)
    db.add(reg)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "You already booked this workshop")
    return reg


def cancel(db: Session, booking_id: int, user: User) -> Registration:
    reg = db.scalar(select(Registration).where(Registration.id == booking_id).with_for_update())
    if reg is None:
        raise AppError(404, "Booking not found")
    if reg.user_id != user.id and user.role != "admin":
        raise AppError(403, "Not your booking")
    if reg.status == "cancelled":
        raise AppError(409, "Booking already cancelled")
    reg.status = "cancelled"
    reg.cancelled_at = datetime.now(timezone.utc)
    db.commit()
    return reg


_VIEW_COLUMNS = (
    Registration.id,
    Registration.status,
    Registration.created_at,
    Registration.cancelled_at,
    Registration.workshop_id,
    Workshop.title,
    Workshop.location,
    Workshop.starts_at,
    Workshop.ends_at,
)


def my_bookings(db: Session, user_id: int, status: str | None) -> list[dict]:
    stmt = (
        select(*_VIEW_COLUMNS)
        .join(Workshop, Workshop.id == Registration.workshop_id)
        .where(Registration.user_id == user_id)
        .order_by(Workshop.starts_at, Registration.id)
    )
    if status:
        stmt = stmt.where(Registration.status == status)
    return [dict(r._mapping) for r in db.execute(stmt)]


def booking_view(db: Session, booking_id: int) -> dict:
    row = db.execute(
        select(*_VIEW_COLUMNS)
        .join(Workshop, Workshop.id == Registration.workshop_id)
        .where(Registration.id == booking_id)
    ).one()
    return dict(row._mapping)


def all_bookings(db: Session) -> list[dict]:
    rows = db.execute(
        select(
            Registration.id,
            Registration.status,
            Registration.created_at,
            Registration.workshop_id,
            Workshop.title,
            User.id.label("user_id"),
            User.name,
            User.email,
        )
        .join(Workshop, Workshop.id == Registration.workshop_id)
        .join(User, User.id == Registration.user_id)
        .order_by(Registration.created_at.desc(), Registration.id.desc())
    )
    return [dict(r._mapping) for r in rows]
