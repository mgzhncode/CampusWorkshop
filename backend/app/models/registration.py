from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Registration(Base):
    """A student's booking of a workshop. Cancelled rows are kept as history."""

    __tablename__ = "registrations"
    __table_args__ = (
        CheckConstraint("status IN ('confirmed','cancelled')", name="status_valid"),
        # DB-level duplicate protection: one ACTIVE registration per user and workshop.
        Index(
            "uq_registrations_active_user_workshop",
            "user_id",
            "workshop_id",
            unique=True,
            postgresql_where=text("status = 'confirmed'"),
        ),
        Index("ix_registrations_workshop_status", "workshop_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    workshop_id: Mapped[int] = mapped_column(ForeignKey("workshops.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(20), default="confirmed", server_default="confirmed")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
