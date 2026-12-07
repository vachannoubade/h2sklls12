from asyncio import gather
from typing import Any
from uuid import UUID

from app.ai.generator import MarketingIntelligenceGenerator
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import AppError
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.marketing import (
    CampaignActivityRecord,
    CampaignGenerateRequest,
    CampaignPlanPreview,
    CampaignResponse,
    CampaignSaveRequest,
    CampaignUpdateRequest,
    ContentGenerateRequest,
    ContentPreviewResponse,
    ContentSaveRequest,
    CustomerSegmentResponse,
    GeneratedContentResponse,
)


class MarketingService:
    def __init__(
        self,
        business_repo: BusinessRepository,
        product_repo: ProductRepository,
        marketing_repo: MarketingRepository,
        generator: MarketingIntelligenceGenerator,
    ) -> None:
        self._businesses = business_repo
        self._products = product_repo
        self._marketing = marketing_repo
        self._generator = generator

    async def _get_owned_business_and_products(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        product_ids: list[UUID],
    ) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        business_task = self._businesses.get_by_id(user, business_id)
        products_task = self._products.list_for_business(user, business_id)
        business, all_products = await gather(business_task, products_task)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or inaccessible.",
                status_code=404,
            )

        by_id = {str(p["id"]): p for p in all_products}

        selected: list[dict[str, Any]] = []
        for pid in product_ids:
            matched = by_id.get(str(pid))
            if not matched:
                raise AppError(
                    code="INVALID_PRODUCT_SELECTION",
                    message="One or more selected products do not belong to this business.",
                    status_code=400,
                )
            selected.append(matched)
        return business, selected

    async def preview_campaign(
        self, user: AuthenticatedUser, req: CampaignGenerateRequest
    ) -> CampaignPlanPreview:
        business, products = await self._get_owned_business_and_products(
            user=user, business_id=req.business_id, product_ids=req.product_ids
        )
        return await self._generator.generate_campaign_plan(
            business, products, req, user_id=user.user_id
        )

    async def save_campaign(
        self, user: AuthenticatedUser, req: CampaignSaveRequest
    ) -> CampaignResponse:
        if req.end_date < req.start_date:
            raise AppError(
                code="INVALID_DATE_RANGE",
                message="Campaign end date cannot be earlier than start date.",
                status_code=422,
            )

        unique_pids = list(dict.fromkeys(str(pid) for pid in req.product_ids))
        await self._get_owned_business_and_products(
            user=user, business_id=req.business_id, product_ids=req.product_ids
        )

        for act in req.activities:
            if act.scheduled_date < req.start_date or act.scheduled_date > req.end_date:
                raise AppError(
                    code="INVALID_ACTIVITY_DATE",
                    message=(
                        "Every campaign activity must fall between the campaign start "
                        "and end dates."
                    ),
                    status_code=422,
                )

        segment_source = (
            "ai_inferred" if req.generation_source == "ai_generated" else "fallback_template"
        )
        content_source = (
            "ai_generated" if req.generation_source == "ai_generated" else "fallback_template"
        )

        bundle: dict[str, Any] = {
            "business_id": str(req.business_id),
            "product_ids": unique_pids,
            "campaign": {
                "name": req.name.strip(),
                "objective": req.objective.strip(),
                "start_date": req.start_date.isoformat(),
                "end_date": req.end_date.isoformat(),
                "budget_paise": req.budget_paise,
                "target_audience": req.target_audience.strip(),
                "selected_channels": req.selected_channels,
                "strategy": req.strategy.strip(),
                "status": req.status,
                "generation_source": req.generation_source,
            },
            "activities": [
                {
                    "scheduled_date": act.scheduled_date.isoformat(),
                    "platform": act.platform,
                    "activity_type": act.activity_type,
                    "description": act.description,
                    "completion_status": "pending",
                }
                for act in req.activities
            ],
            "segments": [
                {
                    "name": seg.name,
                    "description": seg.description,
                    "customer_needs": seg.customer_needs,
                    "recommended_channels": seg.recommended_channels,
                    "rationale": seg.rationale,
                    "source": segment_source,
                }
                for seg in req.segments
            ],
            "contents": [
                {
                    "platform": item.platform,
                    "content_type": item.content_type,
                    "language": item.language,
                    "content_body": item.content_body,
                    "call_to_action": item.call_to_action,
                    "hashtags": item.hashtags,
                    "generation_source": content_source,
                }
                for item in req.contents
            ],
        }

        try:
            saved = await self._marketing.save_campaign_bundle(user=user, bundle=bundle)
        except AppError:
            # The SQL function runs in one PostgreSQL transaction, so a raised
            # error has already rolled back every part of the bundle.
            raise
        except Exception as exc:
            raise AppError(
                code="CAMPAIGN_SAVE_FAILED",
                message=(
                    "The campaign bundle transaction failed and was rolled back by "
                    "PostgreSQL. No partial campaign data was committed."
                ),
                status_code=502,
            ) from exc

        campaign_row = saved.get("campaign")
        saved_pids = saved.get("product_ids") or []
        activity_rows = saved.get("activities") or []
        if not isinstance(campaign_row, dict) or not isinstance(activity_rows, list):
            raise AppError(
                code="CAMPAIGN_SAVE_RESPONSE_INVALID",
                message=(
                    "The campaign transaction completed but its response could not be "
                    "verified. Reload the campaign list before retrying."
                ),
                status_code=502,
            )

        return CampaignResponse.model_validate(
            {
                **campaign_row,
                "product_ids": [UUID(str(pid)) for pid in saved_pids],
                "activities": [CampaignActivityRecord.model_validate(a) for a in activity_rows],
            }
        )

    async def list_campaigns(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> list[CampaignResponse]:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )

        campaigns = await self._marketing.list_campaigns(user, business_id)
        if not campaigns:
            return []

        campaign_ids = [str(c["id"]) for c in campaigns]
        links, activities = await gather(
            self._marketing.list_campaign_products(user, business_id),
            self._marketing.list_activities_for_campaigns(user, campaign_ids),
        )

        pids_by_camp: dict[str, list[UUID]] = {}
        for link in links:
            cid = str(link["campaign_id"])
            pids_by_camp.setdefault(cid, []).append(UUID(str(link["product_id"])))

        acts_by_camp: dict[str, list[CampaignActivityRecord]] = {}
        for act in activities:
            cid = str(act["campaign_id"])
            acts_by_camp.setdefault(cid, []).append(CampaignActivityRecord.model_validate(act))

        return [
            CampaignResponse.model_validate(
                {
                    **c,
                    "product_ids": pids_by_camp.get(str(c["id"]), []),
                    "activities": acts_by_camp.get(str(c["id"]), []),
                }
            )
            for c in campaigns
        ]

    async def update_campaign(
        self,
        user: AuthenticatedUser,
        campaign_id: UUID,
        req: CampaignUpdateRequest,
    ) -> CampaignResponse:
        updates = req.model_dump(exclude_unset=True, mode="json")
        if not updates:
            raise AppError(
                code="EMPTY_UPDATE",
                message="Please modify at least one campaign field.",
                status_code=400,
            )
        updated = await self._marketing.update_campaign(user, campaign_id, updates)
        if not updated:
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Campaign not found or inaccessible.",
                status_code=404,
            )
        acts, links = await gather(
            self._marketing.list_activities_for_campaigns(user, [str(campaign_id)]),
            self._marketing.list_campaign_products(user, UUID(str(updated["business_id"]))),
        )
        product_ids = [
            UUID(str(link["product_id"]))
            for link in links
            if str(link["campaign_id"]) == str(campaign_id)
        ]
        return CampaignResponse.model_validate(
            {
                **updated,
                "product_ids": product_ids,
                "activities": [CampaignActivityRecord.model_validate(a) for a in acts],
            }
        )

    async def delete_campaign(self, user: AuthenticatedUser, campaign_id: UUID) -> None:
        campaign = await self._marketing.get_campaign(user, campaign_id)
        if not campaign:
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Campaign not found or inaccessible.",
                status_code=404,
            )
        await self._marketing.delete_campaign(user, campaign_id)

    async def list_segments(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> list[CustomerSegmentResponse]:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        rows = await self._marketing.list_segments(user, business_id)
        return [CustomerSegmentResponse.model_validate(r) for r in rows]

    async def generate_content(
        self, user: AuthenticatedUser, req: ContentGenerateRequest
    ) -> ContentPreviewResponse:
        business, selected_products = await self._get_owned_business_and_products(
            user=user, business_id=req.business_id, product_ids=req.product_ids
        )
        if not selected_products:
            selected_products = await self._products.list_for_business(
                user, req.business_id, active_only=True
            )
        return await self._generator.generate_single_content(
            business, selected_products, req, user_id=user.user_id
        )

    async def save_content(
        self, user: AuthenticatedUser, req: ContentSaveRequest
    ) -> GeneratedContentResponse:
        business = await self._businesses.get_by_id(user, req.business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        if req.campaign_id is not None:
            camp = await self._marketing.get_campaign(user, req.campaign_id)
            if not camp or str(camp["business_id"]) != str(req.business_id):
                raise AppError(
                    code="INVALID_CAMPAIGN",
                    message="Selected campaign does not belong to this business.",
                    status_code=400,
                )

        rows = await self._marketing.create_contents(
            user=user,
            records=[
                {
                    "business_id": str(req.business_id),
                    "campaign_id": str(req.campaign_id) if req.campaign_id else None,
                    "platform": req.platform.strip(),
                    "content_type": req.content_type,
                    "language": req.language,
                    "content_body": req.content_body.strip(),
                    "call_to_action": req.call_to_action.strip(),
                    "hashtags": [h.strip() for h in req.hashtags if h.strip()],
                    "generation_source": req.generation_source,
                }
            ],
        )
        return GeneratedContentResponse.model_validate(rows[0])

    async def list_contents(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[GeneratedContentResponse]:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        rows = await self._marketing.list_contents(user, business_id, campaign_id)
        return [GeneratedContentResponse.model_validate(r) for r in rows]
