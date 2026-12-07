from datetime import UTC, datetime, timedelta

import httpx
import jwt
import pytest

from app.config.settings import Settings
from app.main import create_app


def _make_hs256_token(
    secret: str,
    sub: str = "user-123",
    expired: bool = False,
    role: str = "authenticated",
) -> str:
    now = datetime.now(UTC)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(minutes=15)
    payload = {
        "sub": sub,
        "email": "owner@chaihouse.in",
        "role": role,
        "aud": "authenticated",
        "iss": "https://example.supabase.co/auth/v1",
        "exp": exp,
    }
    return jwt.encode(payload, secret, algorithm="HS256")


@pytest.mark.asyncio
async def test_protected_endpoint_rejects_missing_auth_header() -> None:
    app = create_app(Settings(_env_file=None))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/auth/me")

    assert response.status_code == 401
    body = response.json()
    assert body["ok"] is False
    assert body["error"]["code"] == "UNAUTHORIZED"


@pytest.mark.asyncio
async def test_protected_endpoint_rejects_malformed_bearer_token() -> None:
    app = create_app(Settings(_env_file=None))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"})

    assert response.status_code == 401
    body = response.json()
    assert body["ok"] is False
    assert body["error"]["code"] == "INVALID_TOKEN"


@pytest.mark.asyncio
async def test_protected_endpoint_accepts_valid_signed_token_and_rejects_expired() -> None:
    secret = "stage00-test-signing-secret-at-least-32-bytes"
    settings = Settings(
        _env_file=None,
        supabase_jwt_secret=secret,
        supabase_jwt_issuer="https://example.supabase.co/auth/v1",
        supabase_jwt_audience="authenticated",
    )
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        valid_token = _make_hs256_token(secret=secret, sub="11111111-1111-1111-1111-111111111111")
        ok_res = await client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"}
        )
        assert ok_res.status_code == 200
        assert ok_res.json()["data"]["user_id"] == "11111111-1111-1111-1111-111111111111"
        assert ok_res.json()["data"]["email"] == "owner@chaihouse.in"

        expired_token = _make_hs256_token(secret=secret, expired=True)
        exp_res = await client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
        )
        assert exp_res.status_code == 401
        assert exp_res.json()["error"]["code"] == "TOKEN_EXPIRED"

        malformed_sub = _make_hs256_token(secret=secret, sub="not-a-uuid")
        sub_res = await client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {malformed_sub}"}
        )
        assert sub_res.status_code == 401
        assert sub_res.json()["error"]["code"] == "INVALID_TOKEN_CLAIMS"

        service_role = _make_hs256_token(
            secret=secret,
            sub="11111111-1111-1111-1111-111111111111",
            role="service_role",
        )
        role_res = await client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {service_role}"}
        )
        assert role_res.status_code == 401
        assert role_res.json()["error"]["code"] == "INVALID_TOKEN_ROLE"


def test_verifier_validates_es256_asymmetric_supabase_jwt() -> None:
    from types import SimpleNamespace

    from cryptography.hazmat.primitives.asymmetric import ec

    from app.auth.verifier import SupabaseTokenVerifier

    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    issuer = "https://kqfcinsdtruxbtnyepwf.supabase.co/auth/v1"
    now = datetime.now(UTC)

    token = jwt.encode(
        {
            "sub": "22222222-2222-2222-2222-222222222222",
            "email": "cafe@marketmate.in",
            "role": "authenticated",
            "aud": "authenticated",
            "iss": issuer,
            "exp": now + timedelta(minutes=20),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-ec-kid"},
    )

    class StubJWKClient:
        def get_signing_key_from_jwt(self, _jwt_token: str) -> object:
            return SimpleNamespace(key=public_key)

    settings = Settings(
        _env_file=None,
        supabase_url="https://kqfcinsdtruxbtnyepwf.supabase.co",
        supabase_publishable_key="sb_publishable_test",
    )
    verifier = SupabaseTokenVerifier(settings, jwks_client=StubJWKClient())  # type: ignore[arg-type]
    user = verifier.verify(token)

    assert user.user_id == "22222222-2222-2222-2222-222222222222"
    assert user.email == "cafe@marketmate.in"
    assert user.role == "authenticated"
    assert user.raw_token == token
