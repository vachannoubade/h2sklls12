"""Measure the deterministic Python analytics engine on a synthetic dataset.

This is a local CPU benchmark, not a live database benchmark. It exists so
performance claims in the audit report can be reproduced instead of guessed.

Usage (from the repository root):

    backend\\.venv\\Scripts\\python.exe backend\\scripts\\benchmark_analytics.py --rows 10000 --runs 5
"""

from __future__ import annotations

import argparse
import json
import statistics
import time
from datetime import date, timedelta
from typing import Any

from app.analytics.engine import compute_analytics_bundle


def build_rows(row_count: int) -> list[dict[str, Any]]:
    platforms = ["Instagram", "WhatsApp", "Facebook", "Local Walk-in"]
    start = date(2026, 1, 1)
    rows: list[dict[str, Any]] = []
    for index in range(row_count):
        rows.append(
            {
                "campaign_id": f"00000000-0000-0000-0000-{index % 50:012d}",
                "date": (start + timedelta(days=index % 365)).isoformat(),
                "platform": platforms[index % len(platforms)],
                "reach": 100 + (index % 900),
                "impressions": 150 + (index % 1200) if index % 5 else None,
                "engagements": 10 + (index % 80),
                "clicks": 2 + (index % 20),
                "conversions": index % 4,
                "spend_paise": 1000 + (index % 5000),
                "attributed_revenue_paise": 2000 + (index % 9000),
                "data_source": "demo" if index % 7 == 0 else "manual",
            }
        )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", type=int, default=10_000)
    parser.add_argument("--runs", type=int, default=5)
    args = parser.parse_args()
    if args.rows < 1 or args.runs < 1:
        raise SystemExit("--rows and --runs must be positive integers")

    rows = build_rows(args.rows)
    # Warm up imports/caches so the reported figures reflect steady-state
    # aggregation rather than first-call import overhead.
    compute_analytics_bundle(rows)

    durations: list[float] = []
    for _ in range(args.runs):
        started = time.perf_counter()
        compute_analytics_bundle(rows)
        durations.append((time.perf_counter() - started) * 1000)

    result = {
        "rows": args.rows,
        "runs": args.runs,
        "warmup_runs": 1,
        "median_ms": round(statistics.median(durations), 2),
        "min_ms": round(min(durations), 2),
        "max_ms": round(max(durations), 2),
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
