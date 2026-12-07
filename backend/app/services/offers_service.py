from dataclasses import asdict
from uuid import UUID

from app.analytics.contracts import safe_percentage
from app.auth.verifier import AuthenticatedUser
from app.domain.offers import evaluate_product_offer
from app.middleware.error_handlers import AppError
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.offers_repo import OffersRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.offers import (
    OfferResponse,
    OfferSaveRequest,
    OfferSimulateRequest,
    OfferSimulationResponse,
    OfferSuggestionSchema,
)


class OffersService:
    def __init__(
        self,
        business_repo: BusinessRepository,
        product_repo: ProductRepository,
        marketing_repo: MarketingRepository,
        offers_repo: OffersRepository,
    ) -> None:
        self._businesses = business_repo
        self._products = product_repo
        self._marketing = marketing_repo
        self._offers = offers_repo

    async def simulate_offer(
        self, user: AuthenticatedUser, req: OfferSimulateRequest
    ) -> OfferSimulationResponse:
        product = await self._products.get_by_id(user, req.product_id)
        if not product:
            raise AppError(
                code="PRODUCT_NOT_FOUND",
                message="Product not found or inaccessible.",
                status_code=404,
            )

        result = evaluate_product_offer(
            selling_price_paise=int(product["selling_price_paise"]),
            variable_cost_paise=int(product["variable_cost_paise"]),
            discount_basis_points=req.discount_basis_points,
            target_min_margin_basis_points=req.target_min_margin_basis_points,
            product_name=str(product["name"]),
        )
        data = asdict(result)
        suggestions = [OfferSuggestionSchema.model_validate(s) for s in data.pop("suggestions")]
        return OfferSimulationResponse(
            product_id=req.product_id,
            product_name=str(product["name"]),
            suggestions=suggestions,
            **data,
        )

    async def save_offer(self, user: AuthenticatedUser, req: OfferSaveRequest) -> OfferResponse:
        business = await self._businesses.get_by_id(user, req.business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )

        product = await self._products.get_by_id(user, req.product_id)
        if not product or str(product["business_id"]) != str(req.business_id):
            raise AppError(
                code="PRODUCT_NOT_FOUND",
                message="Selected product does not belong to this business.",
                status_code=400,
            )

        campaign = await self._marketing.get_campaign(user, req.campaign_id)
        if not campaign or str(campaign["business_id"]) != str(req.business_id):
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Selected campaign does not belong to this business.",
                status_code=400,
            )

        evaluation = evaluate_product_offer(
            selling_price_paise=int(product["selling_price_paise"]),
            variable_cost_paise=int(product["variable_cost_paise"]),
            discount_basis_points=req.discount_basis_points,
            target_min_margin_basis_points=req.target_min_margin_basis_points,
            product_name=str(product["name"]),
        )

        if not evaluation.is_safe_to_save:
            raise AppError(
                code="UNSAFE_OFFER_REJECTED",
                message=(
                    evaluation.warning_message
                    or "Offer violates unit profitability or target margin constraints."
                ),
                status_code=422,
            )

        created = await self._offers.create_offer(
            user=user,
            record={
                "business_id": str(req.business_id),
                "campaign_id": str(req.campaign_id),
                "product_id": str(req.product_id),
                "offer_type": req.offer_type,
                "original_price_paise": evaluation.original_price_paise,
                "cost_snapshot_paise": evaluation.variable_cost_paise,
                "discount_basis_points": evaluation.discount_basis_points,
                "final_price_paise": evaluation.final_price_paise,
                "gross_profit_paise": evaluation.gross_profit_after_discount_paise,
            },
        )
        margin_pct = safe_percentage(
            int(created["gross_profit_paise"]), int(created["final_price_paise"])
        )
        return OfferResponse.model_validate({**created, "gross_margin_pct": margin_pct})

    async def list_offers(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[OfferResponse]:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        rows = await self._offers.list_offers(user, business_id, campaign_id)
        return [
            OfferResponse.model_validate(
                {
                    **row,
                    "gross_margin_pct": safe_percentage(
                        int(row["gross_profit_paise"]), int(row["final_price_paise"])
                    ),
                }
            )
            for row in rows
        ]
