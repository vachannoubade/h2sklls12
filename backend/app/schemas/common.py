from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


class ResponseMeta(BaseModel):
    request_id: str
    timestamp: str = Field(default_factory=utc_now_iso)


class ApiSuccess[T](BaseModel):
    ok: bool = True
    data: T
    meta: ResponseMeta


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any | None = None


class ApiError(BaseModel):
    ok: bool = False
    error: ErrorDetail
    meta: ResponseMeta
