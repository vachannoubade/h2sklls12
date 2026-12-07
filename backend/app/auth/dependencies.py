from fastapi import Depends, Header

from app.auth.verifier import AuthenticatedUser, SupabaseTokenVerifier
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import AppError


def get_token_verifier(settings: Settings = Depends(get_settings)) -> SupabaseTokenVerifier:
    return SupabaseTokenVerifier(settings)


def get_current_user(
    authorization: str | None = Header(default=None),
    verifier: SupabaseTokenVerifier = Depends(get_token_verifier),
) -> AuthenticatedUser:
    if not authorization:
        raise AppError(
            code="UNAUTHORIZED",
            message="Authentication is required to access this resource.",
            status_code=401,
        )

    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise AppError(
            code="INVALID_AUTH_HEADER",
            message="Authorization header must use Bearer token format.",
            status_code=401,
        )

    return verifier.verify(parts[1].strip())


def get_optional_user(
    authorization: str | None = Header(default=None),
    verifier: SupabaseTokenVerifier = Depends(get_token_verifier),
) -> AuthenticatedUser | None:
    """Verify an optional Bearer token for public readiness probes.

    Invalid or expired tokens are treated as "no verified user" rather than
    failing a public health request. They are never trusted for data access.
    """
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return None
    try:
        return verifier.verify(parts[1].strip())
    except AppError:
        return None
