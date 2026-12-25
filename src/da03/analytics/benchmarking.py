"""Case-mix-adjusted agency benchmarking via indirect standardization and log-linear OLS."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf


def compute_casemix_adjusted_agency_benchmark(
    cohort_df: pd.DataFrame,
    min_agency_closed: int = 50,
) -> pd.DataFrame:
    """Compare agencies against case-mix-expected resolution times using indirect standardization.

    For each agency's closed requests, expected duration is computed from the citywide median
    resolution time of each problem_group weighted by that agency's problem_group composition.
    An Observed-to-Expected (O/E) ratio < 1.0 indicates faster median resolution than expected
    given the agency's case-mix; > 1.0 indicates slower resolution than expected.
    """
    closed = cohort_df.loc[
        (cohort_df["event_observed"] == 1) & cohort_df["observed_duration_hours"].notna()
    ].copy()
    if closed.empty:
        return pd.DataFrame()

    # Citywide benchmark per problem_group
    city_bench = (
        closed.groupby("problem_group", as_index=False)["observed_duration_hours"]
        .median()
        .rename(columns={"observed_duration_hours": "citywide_group_median_hours"})
    )

    agency_group = (
        closed.groupby(["agency_code", "problem_group"], as_index=False)
        .agg(
            group_closed_count=("observed_duration_hours", "count"),
            group_observed_median=("observed_duration_hours", "median"),
        )
        .merge(city_bench, on="problem_group", how="left")
    )

    agency_totals = (
        closed.groupby("agency_code", as_index=False)
        .agg(
            closed_requests=("observed_duration_hours", "count"),
            raw_median_hours=("observed_duration_hours", "median"),
            raw_p90_hours=("observed_duration_hours", lambda s: float(np.quantile(s, 0.90))),
        )
    )
    agency_totals = agency_totals.loc[agency_totals["closed_requests"] >= min_agency_closed]

    merged = agency_group.merge(agency_totals, on="agency_code", how="inner")
    merged["weight"] = merged["group_closed_count"] / merged["closed_requests"]
    merged["weighted_expected_hours"] = merged["weight"] * merged["citywide_group_median_hours"]
    merged["weighted_observed_hours"] = merged["weight"] * merged["group_observed_median"]

    summary = (
        merged.groupby(["agency_code", "closed_requests", "raw_median_hours", "raw_p90_hours"], as_index=False)
        .agg(
            expected_casemix_hours=("weighted_expected_hours", "sum"),
            stratified_observed_hours=("weighted_observed_hours", "sum"),
        )
    )
    summary["oe_ratio"] = np.where(
        summary["expected_casemix_hours"] > 0,
        summary["stratified_observed_hours"] / summary["expected_casemix_hours"],
        np.nan,
    )

    for col in ("raw_median_hours", "raw_p90_hours", "expected_casemix_hours", "stratified_observed_hours", "oe_ratio"):
        summary[col] = summary[col].round(3)

    return summary.sort_values("oe_ratio", ascending=True).reset_index(drop=True)


def fit_casemix_log_ols(
    cohort_df: pd.DataFrame,
    top_n_agencies: int = 8,
) -> dict[str, Any]:
    """Fit an observational HC3-robust OLS regression on log1p(resolution_hours).

    Controls for agency_code, problem_group, borough, and is_weekend.
    Note: Observational adjustment only; coefficients must NOT be interpreted causally.
    """
    closed = cohort_df.loc[
        (cohort_df["event_observed"] == 1) & cohort_df["observed_duration_hours"].notna()
    ].copy()
    if closed.empty:
        return {"n_obs": 0, "r_squared": None, "adj_r_squared": None, "coefficients": pd.DataFrame()}

    top_agencies = closed["agency_code"].value_counts().head(top_n_agencies).index.tolist()
    model_df = closed.loc[closed["agency_code"].isin(top_agencies)].copy()
    model_df["log_duration"] = np.log1p(model_df["observed_duration_hours"].astype(float))
    model_df["is_weekend_int"] = model_df["is_weekend"].astype(int)

    model = smf.ols(
        "log_duration ~ C(agency_code) + C(problem_group) + C(borough) + is_weekend_int",
        data=model_df,
    ).fit(cov_type="HC3")

    ci = model.conf_int()
    coef_df = pd.DataFrame(
        {
            "term": model.params.index,
            "coef": model.params.values,
            "std_err_hc3": model.bse.values,
            "p_value": model.pvalues.values,
            "ci_lower": ci[0].values,
            "ci_upper": ci[1].values,
        }
    )
    return {
        "n_obs": int(model.nobs),
        "r_squared": round(float(model.rsquared), 4),
        "adj_r_squared": round(float(model.rsquared_adj), 4),
        "coefficients": coef_df,
    }
