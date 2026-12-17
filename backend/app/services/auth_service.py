from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import User
from app.security import DUMMY_HASH, hash_password, verify_password


def register(db: Session, name: str, email: str, password: str) -> User:
    email = email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise AppError(409, "Email already registered")
    user = User(name=name, email=email, password_hash=hash_password(password), role="student")
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two simultaneous registrations with the same e-mail
        db.rollback()
        raise AppError(409, "Email already registered")
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    ok = verify_password(password, user.password_hash if user else DUMMY_HASH)
    if not user or not ok:
        raise AppError(401, "Invalid credentials")
    return user
