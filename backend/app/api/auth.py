from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import get_request_id
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.domain import AuthenticatedUserDTO

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=ApiSuccess[AuthenticatedUserDTO])
async def get_authenticated_me(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiSuccess[AuthenticatedUserDTO]:
    return ApiSuccess(
        data=AuthenticatedUserDTO(
            user_id=user.user_id,
            email=user.email,
            role=user.role,
        ),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
