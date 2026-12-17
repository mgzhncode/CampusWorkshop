import time
from collections import defaultdict, deque

from app.config import settings
from app.errors import AppError


class RateLimiter:
    """In-memory sliding window per key (resets on restart; fine for a single-process app)."""

    def __init__(self, max_events: int, window_seconds: int):
        self.max_events = max_events
        self.window = window_seconds
        self.enabled = settings.rate_limit_enabled
        self._events: dict[str, deque[float]] = defaultdict(deque)

    def _prune(self, key: str) -> deque[float]:
        q = self._events[key]
        cutoff = time.monotonic() - self.window
        while q and q[0] < cutoff:
            q.popleft()
        return q

    def check(self, key: str) -> None:
        if self.enabled and len(self._prune(key)) >= self.max_events:
            raise AppError(429, "Too many attempts, try again later")

    def record(self, key: str) -> None:
        if self.enabled:
            self._prune(key).append(time.monotonic())

    def reset(self) -> None:
        self._events.clear()


# Failed logins only (successful logins do not consume the budget).
login_limiter = RateLimiter(max_events=10, window_seconds=15 * 60)
register_limiter = RateLimiter(max_events=20, window_seconds=60 * 60)
