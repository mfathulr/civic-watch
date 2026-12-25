"""Descriptive workload pressure prioritization index for operational triage."""

from __future__ import annotations

import numpy as np
import pandas as pd

DEFAULT_WEIGHTS: dict[str, float] = {
    "total_requests": 0.25,
    "open_requests": 0.30,
    "overdue_open_requests": 0.30,
    "backlog_to_closure_ratio": 0.15,
}


def _minmax_scale(series: pd.Series) -> pd.Series:
    s = series.astype(float)
    min_v = float(s.min())
    max_v = float(s.max())
    if max_v <= min_v:
        return pd.Series(np.zeros(len(s)), index=s.index)
    return (s - min_v) / (max_v - min_v)


def compute_workload_pressure_index(
    agency_perf_df: pd.DataFrame,
    weights: dict[str, float] | None = None,
) -> pd.DataFrame:
    """Compute a documented 0-100 analytical prioritization index from agency workload indicators.

    Important: This is a descriptive prioritization index for operational triage,
    NOT a measure of actual staffing capacity or official agency performance.
    """
    if agency_perf_df.empty:
        return pd.DataFrame()

    w = weights if weights is not None else DEFAULT_WEIGHTS
    if not np.isclose(sum(w.values()), 1.0, atol=1e-6):
        raise ValueError(f"Workload pressure weights must sum to 1.0, got {sum(w.values())}")

    df = agency_perf_df.copy()
    df["backlog_to_closure_ratio"] = df["open_requests"] / np.maximum(df["closed_requests"], 1)

    score = pd.Series(np.zeros(len(df)), index=df.index, dtype=float)
    for col, weight in w.items():
        norm_col = f"{col}_norm"
        df[norm_col] = _minmax_scale(df[col].fillna(0.0))
        score += weight * df[norm_col]

    df["prioritization_index_0_100"] = (100.0 * score).round(2)
    df["pressure_tier"] = pd.cut(
        df["prioritization_index_0_100"],
        bins=[-0.01, 25.0, 55.0, 100.01],
        labels=["Low", "Medium", "High"],
    ).astype(str)

    cols = [
        "agency_code",
        "agency_name",
        "total_requests",
        "open_requests",
        "overdue_open_requests",
        "backlog_to_closure_ratio",
        "prioritization_index_0_100",
        "pressure_tier",
    ]
    available = [c for c in cols if c in df.columns]
    result = df[available].copy()
    result["backlog_to_closure_ratio"] = result["backlog_to_closure_ratio"].round(3)
    return result.sort_values("prioritization_index_0_100", ascending=False).reset_index(drop=True)
