"""Unit tests for Phase 06 survival analysis, case-mix benchmarking, and workload pressure."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from da03.analytics.benchmarking import (
    compute_casemix_adjusted_agency_benchmark,
    fit_casemix_log_ols,
)
from da03.analytics.survival import estimate_km_summary, kaplan_meier_curve, log_rank_test
from da03.analytics.workload_pressure import compute_workload_pressure_index


def test_kaplan_meier_curve_handles_right_censoring() -> None:
    # 4 observations: closed at 2h, censored at 4h, closed at 6h, censored at 8h
    durations = np.array([2.0, 4.0, 6.0, 8.0])
    events = np.array([1, 0, 1, 0])

    curve = kaplan_meier_curve(durations, events)
    # At t=2: S = 1 - 1/4 = 0.75
    # At t=4 (censored): S stays 0.75
    # At t=6 (at_risk=2, d=1): S = 0.75 * (1 - 1/2) = 0.375
    assert np.isclose(curve.loc[curve["time_hours"] == 2.0, "survival_prob"].iloc[0], 0.75)
    assert np.isclose(curve.loc[curve["time_hours"] == 4.0, "survival_prob"].iloc[0], 0.75)
    assert np.isclose(curve.loc[curve["time_hours"] == 6.0, "survival_prob"].iloc[0], 0.375)

    summary = estimate_km_summary(durations, events)
    assert summary["n_total"] == 4
    assert summary["n_events"] == 2
    assert summary["n_censored"] == 2
    assert summary["km_median_hours"] == 6.0
    assert summary["naive_closed_median_hours"] == 4.0  # naive underestimates vs KM!


def test_log_rank_test_separates_fast_vs_slow_cohorts() -> None:
    fast_t = np.array([1.0, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0])
    fast_e = np.ones(len(fast_t), dtype=int)
    slow_t = np.array([20.0, 24.0, 30.0, 36.0, 40.0, 48.0, 50.0, 60.0])
    slow_e = np.ones(len(slow_t), dtype=int)

    res = log_rank_test(fast_t, fast_e, slow_t, slow_e)
    assert res.chi2_statistic > 5.0
    assert res.p_value < 0.05


def test_casemix_benchmarking_and_log_ols() -> None:
    rng = np.random.default_rng(42)
    rows = []
    for agency, scale in [("FAST", 2.0), ("SLOW", 10.0)]:
        for pgroup, mult in [("Noise", 1.0), ("Housing", 3.0)]:
            for i in range(40):
                rows.append(
                    {
                        "agency_code": agency,
                        "problem_group": pgroup,
                        "borough": "BROOKLYN" if i % 2 == 0 else "MANHATTAN",
                        "is_weekend": i % 5 == 0,
                        "event_observed": 1,
                        "observed_duration_hours": float(scale * mult + rng.uniform(0.1, 1.0)),
                    }
                )
    df = pd.DataFrame(rows)
    bench = compute_casemix_adjusted_agency_benchmark(df, min_agency_closed=10)
    assert list(bench["agency_code"]) == ["FAST", "SLOW"]
    assert bench.loc[bench["agency_code"] == "FAST", "oe_ratio"].iloc[0] < 1.0
    assert bench.loc[bench["agency_code"] == "SLOW", "oe_ratio"].iloc[0] > 1.0

    ols_res = fit_casemix_log_ols(df, top_n_agencies=2)
    assert ols_res["n_obs"] == 160
    assert ols_res["r_squared"] > 0.8


def test_workload_pressure_index_bounds_and_validation() -> None:
    df = pd.DataFrame(
        [
            {"agency_code": "A", "agency_name": "Agency A", "total_requests": 1000, "closed_requests": 400, "open_requests": 600, "overdue_open_requests": 300},
            {"agency_code": "B", "agency_name": "Agency B", "total_requests": 200, "closed_requests": 190, "open_requests": 10, "overdue_open_requests": 0},
        ]
    )
    out = compute_workload_pressure_index(df)
    assert out.loc[0, "agency_code"] == "A"
    assert out.loc[0, "prioritization_index_0_100"] == 100.0
    assert out.loc[1, "prioritization_index_0_100"] == 0.0

    with pytest.raises(ValueError, match="sum to 1.0"):
        compute_workload_pressure_index(df, weights={"total_requests": 0.5})
