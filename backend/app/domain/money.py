from decimal import ROUND_HALF_UP, Decimal

BASIS_POINTS_SCALE = 10_000


def rupees_to_paise(rupees: Decimal | int | str) -> int:
    """Convert an INR amount to integer paise using Decimal arithmetic."""
    value = Decimal(str(rupees))
    if value < 0:
        raise ValueError("Monetary amount cannot be negative.")
    return int((value * Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def format_inr_from_paise(paise: int) -> str:
    """Format integer paise into a human-readable INR string (e.g., ₹1,250.00)."""
    sign = "-" if paise < 0 else ""
    abs_paise = abs(paise)
    rupees, rem_paise = divmod(abs_paise, 100)
    rupees_str = _format_indian_integer(rupees)
    return f"{sign}₹{rupees_str}.{rem_paise:02d}"


def _format_indian_integer(value: int) -> str:
    digits = str(value)
    if len(digits) <= 3:
        return digits
    last_three = digits[-3:]
    rest = digits[:-3]
    groups: list[str] = []
    while len(rest) > 2:
        groups.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        groups.append(rest)
    groups.reverse()
    return f"{','.join(groups)},{last_three}"


def calculate_offer_snapshot(
    original_price_paise: int,
    variable_cost_paise: int,
    discount_basis_points: int,
) -> dict[str, int]:
    """Deterministically calculate discounted price and gross profit in integer paise."""
    if original_price_paise < 0 or variable_cost_paise < 0:
        raise ValueError("Price and variable cost must be non-negative.")
    if not (0 <= discount_basis_points <= BASIS_POINTS_SCALE):
        raise ValueError("Discount basis points must be between 0 and 10000.")

    discount_amount = int(
        (
            Decimal(original_price_paise)
            * Decimal(discount_basis_points)
            / Decimal(BASIS_POINTS_SCALE)
        ).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )
    final_price_paise = original_price_paise - discount_amount
    gross_profit_paise = final_price_paise - variable_cost_paise
    return {
        "original_price_paise": original_price_paise,
        "cost_snapshot_paise": variable_cost_paise,
        "discount_basis_points": discount_basis_points,
        "final_price_paise": final_price_paise,
        "gross_profit_paise": gross_profit_paise,
    }
