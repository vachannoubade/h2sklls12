from decimal import ROUND_HALF_UP, Decimal


def safe_ratio(
    numerator: int | Decimal, denominator: int | Decimal, places: int = 4
) -> float | None:
    """Return a rounded ratio or None when the denominator is zero or negative.

    Never divides by zero and never substitutes 0.0 for an undefined metric.
    """
    den = Decimal(denominator)
    if den <= 0:
        return None
    num = Decimal(numerator)
    quant = Decimal("1") if places == 0 else Decimal(f"1e-{places}")
    return float((num / den).quantize(quant, rounding=ROUND_HALF_UP))


def safe_percentage(numerator: int | Decimal, denominator: int | Decimal) -> float | None:
    """Return percentage (0-100 scale, 2 decimal places) or None if undefined."""
    den = Decimal(denominator)
    if den <= 0:
        return None
    pct = (Decimal(numerator) * Decimal(100)) / den
    return float(pct.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
