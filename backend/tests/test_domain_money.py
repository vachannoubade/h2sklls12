import pytest

from app.analytics.contracts import safe_percentage, safe_ratio
from app.domain.money import (
    calculate_offer_snapshot,
    format_inr_from_paise,
    rupees_to_paise,
)


def test_rupees_to_paise_and_formatting() -> None:
    assert rupees_to_paise("1250.50") == 125050
    assert format_inr_from_paise(125050) == "₹1,250.50"
    assert format_inr_from_paise(10000000) == "₹1,00,000.00"


def test_rupees_to_paise_rejects_negative_values() -> None:
    with pytest.raises(ValueError):
        rupees_to_paise("-10.00")


def test_deterministic_offer_snapshot() -> None:
    # ₹499.00 selling price, ₹220.00 variable cost, 15.00% discount (1500 bps)
    snap = calculate_offer_snapshot(
        original_price_paise=49900,
        variable_cost_paise=22000,
        discount_basis_points=1500,
    )
    assert snap["final_price_paise"] == 42415
    assert snap["gross_profit_paise"] == 20415


def test_analytics_safe_division_never_divides_by_zero() -> None:
    assert safe_ratio(100, 0) is None
    assert safe_percentage(10, 0) is None
    assert safe_percentage(25, 200) == 12.5
    assert safe_ratio(45000, 15000, places=2) == 3.0
