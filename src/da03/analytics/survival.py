"""Kaplan-Meier survival analysis and log-rank testing for right-censored service requests."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats


@dataclass(frozen=True)
class LogRankResult:
    """Result of a two-sample Mantel-Haenszel log-rank test."""

    chi2_statistic: float
    p_value: float
    n_group_a: int
    n_group_b: int


def kaplan_meier_curve(
    durations: np.ndarray | pd.Series,
    events: np.ndarray | pd.Series,
    alpha: float = 0.05,
) -> pd.DataFrame:
    """Compute the Kaplan-Meier survival curve with Greenwood confidence intervals.

    Event = 1 indicates request closure; Event = 0 indicates right-censored open request.
    S(t) is the probability that a request remains OPEN beyond time t (hours).
    """
    t = np.asarray(durations, dtype=float)
    e = np.asarray(events, dtype=int)
    valid = np.isfinite(t) & (t >= 0.0) & np.isin(e, [0, 1])
    t = t[valid]
    e = e[valid]

    if len(t) == 0:
        return pd.DataFrame(
            columns=["time_hours", "at_risk", "events", "censored", "survival_prob", "ci_lower", "ci_upper"]
        )

    order = np.argsort(t, kind="mergesort")
    t_sorted = t[order]
    e_sorted = e[order]

    unique_times, start_idx, counts = np.unique(t_sorted, return_index=True, return_counts=True)
    event_counts = np.add.reduceat(e_sorted, start_idx)
    censored_counts = counts - event_counts

    n_total = len(t_sorted)
    removed_before = np.concatenate(([0], np.cumsum(counts)[:-1]))
    at_risk = n_total - removed_before

    # Survival probability product-limit estimator
    with np.errstate(divide="ignore", invalid="ignore"):
        hazard = np.where(at_risk > 0, event_counts / at_risk, 0.0)
        surv = np.cumprod(1.0 - hazard)

        # Greenwood variance sum term: d_i / (n_i * (n_i - d_i))
        denom = at_risk * (at_risk - event_counts)
        gw_term = np.where(denom > 0, event_counts / denom, 0.0)
        gw_cum = np.cumsum(gw_term)
        se = surv * np.sqrt(gw_cum)

    z_val = float(stats.norm.ppf(1.0 - alpha / 2.0))
    ci_lower = np.clip(surv - z_val * se, 0.0, 1.0)
    ci_upper = np.clip(surv + z_val * se, 0.0, 1.0)

    return pd.DataFrame(
        {
            "time_hours": unique_times,
            "at_risk": at_risk.astype(int),
            "events": event_counts.astype(int),
            "censored": censored_counts.astype(int),
            "survival_prob": surv,
            "ci_lower": ci_lower,
            "ci_upper": ci_upper,
        }
    )


def _survival_at_horizon(curve: pd.DataFrame, horizon_hours: float) -> float | None:
    if curve.empty:
        return None
    sub = curve.loc[curve["time_hours"] <= horizon_hours]
    if sub.empty:
        return 1.0
    return float(sub["survival_prob"].iloc[-1])


def estimate_km_summary(
    durations: np.ndarray | pd.Series,
    events: np.ndarray | pd.Series,
    horizons_hours: tuple[float, ...] = (24.0, 72.0, 168.0),
) -> dict[str, Any]:
    """Compute summary survival statistics comparing naive closed median vs KM median."""
    t = np.asarray(durations, dtype=float)
    e = np.asarray(events, dtype=int)
    valid = np.isfinite(t) & (t >= 0.0) & np.isin(e, [0, 1])
    t = t[valid]
    e = e[valid]

    n_total = int(len(t))
    n_events = int(np.sum(e == 1))
    n_censored = int(np.sum(e == 0))
    naive_closed_median = float(np.median(t[e == 1])) if n_events > 0 else None

    curve = kaplan_meier_curve(t, e)
    below_half = curve.loc[curve["survival_prob"] <= 0.5]
    km_median = float(below_half["time_hours"].iloc[0]) if not below_half.empty else None

    summary: dict[str, Any] = {
        "n_total": n_total,
        "n_events": n_events,
        "n_censored": n_censored,
        "censoring_rate_pct": round(100.0 * n_censored / n_total, 2) if n_total > 0 else 0.0,
        "naive_closed_median_hours": round(naive_closed_median, 2) if naive_closed_median is not None else None,
        "km_median_hours": round(km_median, 2) if km_median is not None else None,
    }
    for h in horizons_hours:
        prob = _survival_at_horizon(curve, h)
        summary[f"prob_still_open_{int(h)}h"] = round(prob, 4) if prob is not None else None
    return summary


def log_rank_test(
    durations_a: np.ndarray | pd.Series,
    events_a: np.ndarray | pd.Series,
    durations_b: np.ndarray | pd.Series,
    events_b: np.ndarray | pd.Series,
) -> LogRankResult:
    """Perform a two-sample Mantel-Haenszel log-rank test between two right-censored cohorts."""
    ta = np.asarray(durations_a, dtype=float)
    ea = np.asarray(events_a, dtype=int)
    tb = np.asarray(durations_b, dtype=float)
    eb = np.asarray(events_b, dtype=int)

    event_times = np.unique(np.concatenate([ta[ea == 1], tb[eb == 1]]))
    if len(event_times) == 0:
        return LogRankResult(chi2_statistic=0.0, p_value=1.0, n_group_a=len(ta), n_group_b=len(tb))

    ta_sorted = np.sort(ta)
    tb_sorted = np.sort(tb)
    na = len(ta_sorted) - np.searchsorted(ta_sorted, event_times, side="left")
    nb = len(tb_sorted) - np.searchsorted(tb_sorted, event_times, side="left")
    n_tot = na + nb

    # Count events at each unique event time
    da = np.searchsorted(np.sort(ta[ea == 1]), event_times, side="right") - np.searchsorted(
        np.sort(ta[ea == 1]), event_times, side="left"
    )
    db = np.searchsorted(np.sort(tb[eb == 1]), event_times, side="right") - np.searchsorted(
        np.sort(tb[eb == 1]), event_times, side="left"
    )
    d_tot = da + db

    valid = n_tot > 1
    na, nb, n_tot, da, d_tot = na[valid], nb[valid], n_tot[valid], da[valid], d_tot[valid]

    expected_a = na * (d_tot / n_tot)
    var_a = (na * nb * d_tot * (n_tot - d_tot)) / (n_tot**2 * (n_tot - 1.0))

    total_var = float(np.sum(var_a))
    if total_var <= 0.0:
        return LogRankResult(chi2_statistic=0.0, p_value=1.0, n_group_a=len(ta), n_group_b=len(tb))

    chi2_stat = float(((np.sum(da - expected_a)) ** 2) / total_var)
    p_val = float(stats.chi2.sf(chi2_stat, df=1))
    return LogRankResult(
        chi2_statistic=round(chi2_stat, 4),
        p_value=p_val,
        n_group_a=int(len(ta)),
        n_group_b=int(len(tb)),
    )
