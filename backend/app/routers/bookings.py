from fastapi import APIRouter

from app.deps import DB, AdminUser, CurrentUser, PathId
from app.schemas.booking import (
    AdminBookingsResponse,
    BookingStatus,
    CancelResponse,
    MyBookingsResponse,
)
from app.services import registration_service

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.get("/me", response_model=MyBookingsResponse)
def my_bookings(user: CurrentUser, db: DB, status: BookingStatus | None = None):
    return {"bookings": registration_service.my_bookings(db, user.id, status)}


@router.delete("/{booking_id}", response_model=CancelResponse)
def cancel_booking(booking_id: PathId, user: CurrentUser, db: DB):
    """Cancel own booking (admins may cancel any). Soft-cancel: history is kept, the seat is freed."""
    registration_service.cancel(db, booking_id, user)
    return {"booking": registration_service.booking_view(db, booking_id)}


@router.get("", response_model=AdminBookingsResponse)
def all_bookings(admin: AdminUser, db: DB):
    return {"bookings": registration_service.all_bookings(db)}
