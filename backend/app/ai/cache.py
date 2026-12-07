from __future__ import annotations

import hashlib
import json
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class LiveAIStatusTracker:
    """In-memory tracker of genuine live AI calls made by this process.

    Health endpoints must never claim live AI readiness from configuration alone.
    This tracker records only actual completed Gemini responses.
    """

    last_verified_model: str | None = None
    last_verified_monotonic: float | None = None
    last_failure_reason: str | None = None


_live_ai_state = LiveAIStatusTracker()


def record_live_ai_success(model: str) -> None:
    global _live_ai_state
    _live_ai_state = LiveAIStatusTracker(
        last_verified_model=model,
        last_verified_monotonic=time.monotonic(),
        last_failure_reason=None,
    )


def record_live_ai_failure(reason: str) -> None:
    global _live_ai_state
    _live_ai_state = LiveAIStatusTracker(
        last_verified_model=_live_ai_state.last_verified_model,
        last_verified_monotonic=_live_ai_state.last_verified_monotonic,
        last_failure_reason=reason,
    )


def get_live_ai_state() -> LiveAIStatusTracker:
    return _live_ai_state


def reset_live_ai_state() -> None:
    global _live_ai_state
    _live_ai_state = LiveAIStatusTracker()


class TenantScopedAICache:
    """Bounded TTL + LRU cache for AI outputs strictly partitioned by tenant identity.

    Every cache key includes (user_id, business_id, model, task, payload_digest) so
    cached generations can never leak across accounts or workspaces.
    """

    def __init__(self, max_entries: int = 256, ttl_seconds: int = 600) -> None:
        self._max_entries = max(0, max_entries)
        self._ttl_seconds = max(0, ttl_seconds)
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()

    @staticmethod
    def build_key(
        *,
        user_id: str,
        business_id: str,
        model: str,
        task: str,
        payload: dict[str, Any],
    ) -> str:
        canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        # Explicitly prefix with tenant IDs so key collisions across tenants are impossible.
        return f"{user_id}:{business_id}:{model}:{task}:{digest}"

    def get(self, key: str) -> Any | None:
        if self._max_entries <= 0 or self._ttl_seconds <= 0:
            return None
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if time.monotonic() >= expires_at:
            self._store.pop(key, None)
            return None
        self._store.move_to_end(key)
        return value

    def set(self, key: str, value: Any) -> None:
        if self._max_entries <= 0 or self._ttl_seconds <= 0:
            return
        expires_at = time.monotonic() + self._ttl_seconds
        self._store[key] = (expires_at, value)
        self._store.move_to_end(key)
        while len(self._store) > self._max_entries:
            self._store.popitem(last=False)

    def clear(self) -> None:
        self._store.clear()

    def __len__(self) -> int:
        return len(self._store)
