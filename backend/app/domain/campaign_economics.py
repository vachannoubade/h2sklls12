from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_CEILING, Decimal
from typing import Literal

from app.analytics.contracts import safe_percentage, safe_ratio
from app.domain.money import BASIS_POINTS_SCALE, format_inr_from_paise
from app.domain.offers import _compute_final_price_paise

CampaignProfitStatus = Literal["profitable", "breakeven", "net_loss", "unviable_unit_margin"]


@dataclass(frozen=True)
class CampaignEconomicsResult:
    original_price_paise: int
    variable_cost_paise: int
    discount_basis_points: int
    offer_price_paise: int
    unit_contribution_paise: int
    unit_contribution_margin_pct: float | None
    ad_spend_paise: int
    expected_units_sold: int
    gross_revenue_paise: int
    total_variable_cost_paise: int
    total_contribution_paise: int
    net_contribution_profit_paise: int
    break_even_units: int | None
    break_even_revenue_paise: int | None
    contribution_roas: float | None
    profit_status: CampaignProfitStatus
    explanation: str


def calculate_campaign_contribution_economics(
    *,
    selling_price_paise: int,
    variable_cost_paise: int,
    discount_basis_points: int,
    ad_spend_paise: int,
    expected_units_sold: int,
) -> CampaignEconomicsResult:
    """Deterministic Python campaign contribution-profit and break-even sales calculator.

    All monetary quantities are exact integer paise (1 INR = 100 paise).
    Break-even sales is computed as exact ceiling(ad_spend_paise / unit_contribution_paise)
    so the business owner never underestimates the units required to recover campaign spend.
    """
    if selling_price_paise < 0 or variable_cost_paise < 0 or ad_spend_paise < 0:
        raise ValueError("Monetary values must be non-negative integer paise.")
    if not (0 <= discount_basis_points <= BASIS_POINTS_SCALE):
        raise ValueError("Discount basis points must be between 0 and 10000.")
    if expected_units_sold < 0:
        raise ValueError("Expected units sold must be non-negative.")

    offer_price = _compute_final_price_paise(selling_price_paise, discount_basis_points)
    unit_contribution = offer_price - variable_cost_paise
    unit_margin_pct = safe_percentage(unit_contribution, offer_price)

    gross_revenue = offer_price * expected_units_sold
    total_var_cost = variable_cost_paise * expected_units_sold
    total_contribution = unit_contribution * expected_units_sold
    net_profit = total_contribution - ad_spend_paise
    contribution_roas = safe_ratio(total_contribution, ad_spend_paise, places=2)

    if unit_contribution <= 0:
        break_even_units: int | None = None
        break_even_revenue: int | None = None
        profit_status: CampaignProfitStatus = "unviable_unit_margin"
        explanation = (
            f"At {discount_basis_points / 100:.2f}% off, the offer price "
            f"({format_inr_from_paise(offer_price)}) does not exceed unit variable cost "
            f"({format_inr_from_paise(variable_cost_paise)}). Higher sales volume cannot "
            "recover campaign spend until unit contribution is positive."
        )
    else:
        if ad_spend_paise == 0:
            break_even_units = 0
        else:
            break_even_units = int(
                (Decimal(ad_spend_paise) / Decimal(unit_contribution)).quantize(
                    Decimal("1"), rounding=ROUND_CEILING
                )
            )
        break_even_revenue = break_even_units * offer_price

        if net_profit > 0:
            profit_status = "profitable"
            explanation = (
                f"Each sale contributes {format_inr_from_paise(unit_contribution)} toward ad spend. "
                f"Selling {expected_units_sold} unit(s) generates "
                f"{format_inr_from_paise(net_profit)} net contribution profit after "
                f"{format_inr_from_paise(ad_spend_paise)} ad spend "
                f"(break-even: {break_even_units} sale(s))."
            )
        elif net_profit == 0:
            profit_status = "breakeven"
            explanation = (
                f"Selling {expected_units_sold} unit(s) exactly recovers "
                f"{format_inr_from_paise(ad_spend_paise)} ad spend with ₹0.00 surplus."
            )
        else:
            shortfall = max(0, break_even_units - expected_units_sold)
            profit_status = "net_loss"
            explanation = (
                f"At {expected_units_sold} unit(s), campaign contribution falls short of "
                f"{format_inr_from_paise(ad_spend_paise)} ad spend by "
                f"{format_inr_from_paise(abs(net_profit))}. You need {break_even_units} total "
                f"confirmed sale(s) ({shortfall} more) to break even."
            )

    return CampaignEconomicsResult(
        original_price_paise=selling_price_paise,
        variable_cost_paise=variable_cost_paise,
        discount_basis_points=discount_basis_points,
        offer_price_paise=offer_price,
        unit_contribution_paise=unit_contribution,
        unit_contribution_margin_pct=unit_margin_pct,
        ad_spend_paise=ad_spend_paise,
        expected_units_sold=expected_units_sold,
        gross_revenue_paise=gross_revenue,
        total_variable_cost_paise=total_var_cost,
        total_contribution_paise=total_contribution,
        net_contribution_profit_paise=net_profit,
        break_even_units=break_even_units,
        break_even_revenue_paise=break_even_revenue,
        contribution_roas=contribution_roas,
        profit_status=profit_status,
        explanation=explanation,
    )
