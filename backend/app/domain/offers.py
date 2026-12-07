from dataclasses import dataclass
from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal
from typing import Literal

from app.analytics.contracts import safe_percentage
from app.domain.money import BASIS_POINTS_SCALE, format_inr_from_paise

OfferSafetyStatus = Literal["safe", "below_target_margin", "loss_making", "invalid_pricing"]

PROFIT_SCOPE_NOTE = (
    "Unit gross profit reflects selling price minus unit variable cost and "
    "excludes fixed overheads, taxes, and advertising expenditure."
)


@dataclass(frozen=True)
class OfferSuggestionItem:
    offer_type: str
    title: str
    discount_basis_points: int
    final_price_paise: int
    gross_profit_paise: int
    gross_margin_pct: float | None
    headline: str
    rationale: str


@dataclass(frozen=True)
class OfferEvaluationResult:
    original_price_paise: int
    variable_cost_paise: int
    current_gross_profit_paise: int
    current_gross_margin_pct: float | None
    discount_basis_points: int
    discount_pct: float
    target_min_margin_basis_points: int
    target_min_margin_pct: float
    final_price_paise: int
    gross_profit_after_discount_paise: int
    gross_margin_after_discount_pct: float | None
    max_breakeven_discount_basis_points: int
    max_breakeven_discount_pct: float
    min_safe_offer_price_paise: int | None
    max_safe_discount_basis_points: int | None
    max_safe_discount_pct: float | None
    safety_status: OfferSafetyStatus
    is_safe_to_save: bool
    warning_message: str | None
    scope_disclaimer: str
    suggestions: list[OfferSuggestionItem]


def _compute_final_price_paise(price_paise: int, discount_bps: int) -> int:
    """Conservatively calculate offer price after discount (rounds discount UP to nearest paisa
    so unit profit and gross margin are never overstated).
    """
    if discount_bps <= 0:
        return price_paise
    if discount_bps >= BASIS_POINTS_SCALE:
        return 0
    discount_paise = int(
        (Decimal(price_paise) * Decimal(discount_bps) / Decimal(BASIS_POINTS_SCALE)).quantize(
            Decimal("1"), rounding=ROUND_CEILING
        )
    )
    return max(0, price_paise - discount_paise)


def _meets_target_margin(final_price_paise: int, cost_paise: int, target_margin_bps: int) -> bool:
    if final_price_paise < cost_paise:
        return False
    if target_margin_bps <= 0:
        return final_price_paise >= cost_paise
    if final_price_paise <= 0:
        return False
    if target_margin_bps >= BASIS_POINTS_SCALE:
        return cost_paise == 0 and final_price_paise > 0
    # Exact rational inequality: (P_final - C) / P_final >= M_bps / 10000
    # <=> (P_final - C) * 10000 >= P_final * M_bps
    return (final_price_paise - cost_paise) * BASIS_POINTS_SCALE >= (
        final_price_paise * target_margin_bps
    )


def evaluate_product_offer(
    selling_price_paise: int,
    variable_cost_paise: int,
    discount_basis_points: int,
    target_min_margin_basis_points: int = 2000,
    product_name: str = "Product",
) -> OfferEvaluationResult:
    if selling_price_paise < 0 or variable_cost_paise < 0:
        raise ValueError("Selling price and variable cost must be non-negative integers.")
    if not (0 <= discount_basis_points <= BASIS_POINTS_SCALE):
        raise ValueError("Discount basis points must be between 0 and 10000.")
    if not (0 <= target_min_margin_basis_points <= BASIS_POINTS_SCALE):
        raise ValueError("Target minimum margin basis points must be between 0 and 10000.")

    current_profit = selling_price_paise - variable_cost_paise
    current_margin_pct = safe_percentage(current_profit, selling_price_paise)

    final_price = _compute_final_price_paise(selling_price_paise, discount_basis_points)
    profit_after = final_price - variable_cost_paise
    margin_after_pct = safe_percentage(profit_after, final_price)

    # Break-even maximum discount (conservative floor)
    if selling_price_paise <= 0 or variable_cost_paise >= selling_price_paise:
        max_breakeven_bps = 0
    else:
        max_breakeven_bps = int(
            (
                Decimal(selling_price_paise - variable_cost_paise)
                * Decimal(BASIS_POINTS_SCALE)
                / Decimal(selling_price_paise)
            ).quantize(Decimal("1"), rounding=ROUND_FLOOR)
        )
        while (
            max_breakeven_bps > 0
            and _compute_final_price_paise(selling_price_paise, max_breakeven_bps)
            < variable_cost_paise
        ):
            max_breakeven_bps -= 1

    # Minimum required offer price & maximum margin-preserving discount
    min_safe_price: int | None
    max_safe_bps: int | None

    if selling_price_paise <= 0:
        min_safe_price = (
            0 if variable_cost_paise == 0 and target_min_margin_basis_points == 0 else None
        )
        max_safe_bps = 0 if min_safe_price == 0 else None
    elif target_min_margin_basis_points >= BASIS_POINTS_SCALE:
        if variable_cost_paise == 0:
            min_safe_price = 1
            cand = int(
                (
                    Decimal(selling_price_paise - 1)
                    * Decimal(BASIS_POINTS_SCALE)
                    / Decimal(selling_price_paise)
                ).quantize(Decimal("1"), rounding=ROUND_FLOOR)
            )
            while cand > 0 and _compute_final_price_paise(selling_price_paise, cand) < 1:
                cand -= 1
            max_safe_bps = cand
        else:
            min_safe_price = None
            max_safe_bps = None
    else:
        denom = BASIS_POINTS_SCALE - target_min_margin_basis_points
        min_safe_price = int(
            (Decimal(variable_cost_paise) * Decimal(BASIS_POINTS_SCALE) / Decimal(denom)).quantize(
                Decimal("1"), rounding=ROUND_CEILING
            )
        )
        if min_safe_price > selling_price_paise:
            max_safe_bps = None
        else:
            cand = int(
                (
                    Decimal(selling_price_paise - min_safe_price)
                    * Decimal(BASIS_POINTS_SCALE)
                    / Decimal(selling_price_paise)
                ).quantize(Decimal("1"), rounding=ROUND_FLOOR)
            )
            while cand > 0 and not _meets_target_margin(
                _compute_final_price_paise(selling_price_paise, cand),
                variable_cost_paise,
                target_min_margin_basis_points,
            ):
                cand -= 1
            if _meets_target_margin(
                _compute_final_price_paise(selling_price_paise, cand),
                variable_cost_paise,
                target_min_margin_basis_points,
            ):
                max_safe_bps = cand
            else:
                max_safe_bps = None

    # Safety classification
    safety_status: OfferSafetyStatus
    warning: str | None = None
    is_safe: bool

    if selling_price_paise <= 0 or variable_cost_paise > selling_price_paise:
        safety_status = "invalid_pricing"
        is_safe = False
        warning = (
            "Product selling price is zero or below unit variable cost. "
            "Update product pricing before offering promotional discounts."
        )
    elif profit_after < 0:
        safety_status = "loss_making"
        is_safe = False
        warning = (
            f"This discount creates a unit loss of {format_inr_from_paise(abs(profit_after))} "
            f"per sale. Keep discount at or below {max_breakeven_bps / 100:.2f}% to break even."
        )
    elif not _meets_target_margin(final_price, variable_cost_paise, target_min_margin_basis_points):
        safety_status = "below_target_margin"
        is_safe = False
        if max_safe_bps is None:
            warning = (
                f"Base product margin ({current_margin_pct or 0:.2f}%) is already below your "
                f"requested {target_min_margin_basis_points / 100:.2f}% minimum margin."
            )
        else:
            warning = (
                f"Discount reduces gross margin below your {target_min_margin_basis_points / 100:.2f}% "
                f"floor. Maximum safe discount is {max_safe_bps / 100:.2f}%."
            )
    else:
        safety_status = "safe"
        is_safe = True

    suggestions = _build_deterministic_suggestions(
        product_name=product_name,
        price_paise=selling_price_paise,
        cost_paise=variable_cost_paise,
        max_safe_bps=max_safe_bps,
        target_margin_bps=target_min_margin_basis_points,
    )

    return OfferEvaluationResult(
        original_price_paise=selling_price_paise,
        variable_cost_paise=variable_cost_paise,
        current_gross_profit_paise=current_profit,
        current_gross_margin_pct=current_margin_pct,
        discount_basis_points=discount_basis_points,
        discount_pct=round(discount_basis_points / 100, 2),
        target_min_margin_basis_points=target_min_margin_basis_points,
        target_min_margin_pct=round(target_min_margin_basis_points / 100, 2),
        final_price_paise=final_price,
        gross_profit_after_discount_paise=profit_after,
        gross_margin_after_discount_pct=margin_after_pct,
        max_breakeven_discount_basis_points=max_breakeven_bps,
        max_breakeven_discount_pct=round(max_breakeven_bps / 100, 2),
        min_safe_offer_price_paise=min_safe_price,
        max_safe_discount_basis_points=max_safe_bps,
        max_safe_discount_pct=round(max_safe_bps / 100, 2) if max_safe_bps is not None else None,
        safety_status=safety_status,
        is_safe_to_save=is_safe,
        warning_message=warning,
        scope_disclaimer=PROFIT_SCOPE_NOTE,
        suggestions=suggestions,
    )


def _build_deterministic_suggestions(
    product_name: str,
    price_paise: int,
    cost_paise: int,
    max_safe_bps: int | None,
    target_margin_bps: int,
) -> list[OfferSuggestionItem]:
    if price_paise <= 0 or cost_paise >= price_paise or max_safe_bps is None or max_safe_bps <= 0:
        if price_paise > cost_paise:
            profit = price_paise - cost_paise
            return [
                OfferSuggestionItem(
                    offer_type="value_highlight",
                    title="Zero-discount quality highlight",
                    discount_basis_points=0,
                    final_price_paise=price_paise,
                    gross_profit_paise=profit,
                    gross_margin_pct=safe_percentage(profit, price_paise),
                    headline=f"Enjoy {product_name} at {format_inr_from_paise(price_paise)} — fresh & ready",
                    rationale="Preserves 100% of current unit margin when discount headroom is tight.",
                )
            ]
        return []

    items: list[OfferSuggestionItem] = []

    # 1. Balanced percentage discount (~50% of safe headroom, rounded to clean 100 bps step up to 2000 bps)
    pct_bps = min(max_safe_bps, max(100, (max_safe_bps // 200) * 100))
    pct_bps = min(pct_bps, 2000)
    if not _meets_target_margin(
        _compute_final_price_paise(price_paise, pct_bps), cost_paise, target_margin_bps
    ):
        pct_bps = max_safe_bps
    p1 = _compute_final_price_paise(price_paise, pct_bps)
    prof1 = p1 - cost_paise
    items.append(
        OfferSuggestionItem(
            offer_type="percentage_discount",
            title=f"Flat {pct_bps / 100:.0f}% introductory discount",
            discount_basis_points=pct_bps,
            final_price_paise=p1,
            gross_profit_paise=prof1,
            gross_margin_pct=safe_percentage(prof1, p1),
            headline=f"Flat {pct_bps / 100:.0f}% OFF on {product_name} — now {format_inr_from_paise(p1)}",
            rationale="Uses roughly half of your safe discount headroom while keeping unit margin comfortably above target.",
        )
    )

    # 2. Fixed-price offer near 75% of safe headroom
    fixed_bps = min(max_safe_bps, max(100, int((max_safe_bps * 3) // 4)))
    p2 = _compute_final_price_paise(price_paise, fixed_bps)
    # Snap up to clean whole rupee if possible
    whole_rupee_paise = int(
        (Decimal(p2) / Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * 100
    )
    if cost_paise < whole_rupee_paise < price_paise:
        implied_bps = int(
            (
                Decimal(price_paise - whole_rupee_paise)
                * Decimal(BASIS_POINTS_SCALE)
                / Decimal(price_paise)
            ).quantize(Decimal("1"), rounding=ROUND_FLOOR)
        )
        if 0 < implied_bps <= max_safe_bps:
            fixed_bps = implied_bps
            p2 = _compute_final_price_paise(price_paise, fixed_bps)

    prof2 = p2 - cost_paise
    items.append(
        OfferSuggestionItem(
            offer_type="fixed_price_offer",
            title="Special fixed-price offer",
            discount_basis_points=fixed_bps,
            final_price_paise=p2,
            gross_profit_paise=prof2,
            gross_margin_pct=safe_percentage(prof2, p2),
            headline=f"Special Offer: Get {product_name} for {format_inr_from_paise(p2)} (Save {format_inr_from_paise(price_paise - p2)})",
            rationale="Clear rupee savings message for WhatsApp & local walk-in promotions without breaching your margin floor.",
        )
    )

    # 3. Conservative limited-time weekday / early-bird window offer (~30% of safe headroom)
    lt_bps = min(max_safe_bps, max(100, (max_safe_bps // 300) * 100 or min(250, max_safe_bps)))
    p3 = _compute_final_price_paise(price_paise, lt_bps)
    prof3 = p3 - cost_paise
    items.append(
        OfferSuggestionItem(
            offer_type="limited_time_offer",
            title="Limited-time off-peak / 48-hour offer",
            discount_basis_points=lt_bps,
            final_price_paise=p3,
            gross_profit_paise=prof3,
            gross_margin_pct=safe_percentage(prof3, p3),
            headline=f"48-Hour Offer: {product_name} at {format_inr_from_paise(p3)} on pre-orders",
            rationale="Creates urgency during slower hours while retaining maximum unit gross profit.",
        )
    )

    return items
