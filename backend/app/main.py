from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.errors import register_handlers
from app.routers import auth, bookings, workshops

app = FastAPI(title="Campus Workshop Booking API", version="2.0.0")

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=False,  # JWT is sent in the Authorization header, not cookies
)

register_handlers(app)

app.include_router(auth.router, prefix="/api")
app.include_router(workshops.router, prefix="/api")
app.include_router(bookings.router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}
