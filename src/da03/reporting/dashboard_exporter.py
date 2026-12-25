"""Export curated DuckDB analytical marts to JSON (Web App) and CSV (data/exports)."""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from da03.analytics.benchmarking import compute_casemix_adjusted_agency_benchmark
from da03.analytics.survival import estimate_km_summary, kaplan_meier_curve
from da03.analytics.workload_pressure import compute_workload_pressure_index
from da03.geospatial.spatial_analysis import identify_zip_hotspots, summarize_recurrence_hotspots
from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def _clean_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Convert DataFrame to JSON-safe list of dicts (NaN/NaT -> None, dates -> ISO str)."""
    out = df.copy()
    for col in out.columns:
        if pd.api.types.is_datetime64_any_dtype(out[col]):
            out[col] = out[col].dt.strftime("%Y-%m-%d")
    records = out.replace({np.nan: None}).to_dict(orient="records")
    cleaned: list[dict[str, Any]] = []
    for row in records:
        item: dict[str, Any] = {}
        for k, v in row.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif isinstance(v, (np.integer,)):
                item[k] = int(v)
            elif isinstance(v, (np.floating,)):
                item[k] = None if np.isnan(v) else round(float(v), 4)
            elif isinstance(v, (np.bool_,)):
                item[k] = bool(v)
            else:
                item[k] = v
        cleaned.append(item)
    return cleaned


def _sample_km_curve(curve_df: pd.DataFrame, max_hours: float = 168.0, step_hours: float = 4.0) -> list[dict[str, Any]]:
    """Downsample a KM step curve onto a clean regular grid for lightweight web charting."""
    if curve_df.empty:
        return []
    grid = np.arange(0.0, max_hours + step_hours, step_hours)
    points: list[dict[str, Any]] = []
    for t in grid:
        sub = curve_df.loc[curve_df["time_hours"] <= t]
        if sub.empty:
            points.append({"hour": float(t), "survival_prob": 1.0, "ci_lower": 1.0, "ci_upper": 1.0})
        else:
            last = sub.iloc[-1]
            points.append(
                {
                    "hour": float(t),
                    "survival_prob": round(float(last["survival_prob"]), 4),
                    "ci_lower": round(float(last["ci_lower"]), 4),
                    "ci_upper": round(float(last["ci_upper"]), 4),
                }
            )
    return points


def export_dashboard_bundle(
    db_manager: DuckDBManager,
    json_output_path: Path,
    csv_export_dir: Path | None = None,
) -> dict[str, Any]:
    """Build curated JSON payload for the 5-page React web dashboard from DuckDB marts."""
    with db_manager.connect(read_only=True) as conn:
        kpi_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_requests,
                SUM(CASE WHEN is_closed THEN 1 ELSE 0 END) AS closed_requests,
                SUM(CASE WHEN is_open THEN 1 ELSE 0 END) AS open_backlog,
                ROUND(100.0 * SUM(CASE WHEN is_closed THEN 1 ELSE 0 END) / COUNT(*), 2) AS cohort_closure_rate_pct,
                ROUND(MEDIAN(resolution_hours), 2) AS median_resolution_hours,
                ROUND(QUANTILE_CONT(resolution_hours, 0.90), 2) AS p90_resolution_hours,
                ROUND(100.0 * SUM(CASE WHEN sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) / COUNT(*), 2) AS sla_coverage_pct,
                ROUND(
                    100.0 * SUM(CASE WHEN is_closed AND sla_met = TRUE THEN 1 ELSE 0 END)
                    / NULLIF(SUM(CASE WHEN is_closed AND sla_mapping_status = 'MAPPED' AND resolution_hours IS NOT NULL THEN 1 ELSE 0 END), 0),
                    2
                ) AS closed_sla_compliance_pct,
                ROUND(
                    100.0 * SUM(CASE WHEN is_open AND is_overdue_open = TRUE THEN 1 ELSE 0 END)
                    / NULLIF(SUM(CASE WHEN is_open AND sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END), 0),
                    2
                ) AS open_overdue_rate_pct,
                MIN(CAST(created_timestamp AS DATE)) AS window_start,
                MAX(CAST(created_timestamp AS DATE)) AS window_end,
                MAX(snapshot_cutoff_timestamp) AS snapshot_cutoff
            FROM facts.fact_service_request
            """
        ).fetchdf()

        sla_status_df = conn.execute(
            """
            SELECT
                sla_mapping_status,
                COUNT(*) AS row_count,
                ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 2) AS pct_share
            FROM facts.fact_service_request
            GROUP BY 1
            ORDER BY 2 DESC
            """
        ).fetchdf()

        demand_daily = conn.execute("SELECT * FROM marts.mart_demand_daily ORDER BY created_date").fetchdf()
        problem_pareto = conn.execute("SELECT * FROM marts.mart_demand_problem_pareto ORDER BY demand_rank LIMIT 20").fetchdf()
        agency_perf = conn.execute("SELECT * FROM marts.mart_agency_performance ORDER BY total_requests DESC").fetchdf()

        backlog_city_daily = conn.execute(
            """
            SELECT
                snapshot_date,
                SUM(open_backlog_count) AS open_backlog,
                SUM(new_requests_on_date) AS inflow_new,
                SUM(closed_requests_on_date) AS outflow_closed,
                SUM(net_backlog_change) AS net_change,
                SUM(overdue_open_count) AS overdue_open
            FROM marts.mart_backlog_daily_trend
            GROUP BY 1
            ORDER BY 1
            """
        ).fetchdf()

        backlog_agency_daily = conn.execute(
            """
            SELECT
                snapshot_date,
                agency_code,
                open_backlog_count,
                new_requests_on_date,
                closed_requests_on_date,
                overdue_open_count
            FROM marts.mart_backlog_daily_trend
            ORDER BY snapshot_date, open_backlog_count DESC
            """
        ).fetchdf()

        aging_buckets = conn.execute(
            """
            SELECT
                aging_bucket,
                SUM(open_request_count) AS open_requests,
                SUM(overdue_open_count) AS overdue_open
            FROM marts.mart_backlog_current_aging
            GROUP BY 1
            ORDER BY 2 DESC
            """
        ).fetchdf()

        aging_top_problems = conn.execute(
            """
            SELECT
                agency_code,
                problem,
                SUM(open_request_count) AS open_requests,
                SUM(overdue_open_count) AS overdue_open,
                ROUND(MAX(max_open_age_hours), 1) AS max_age_hours
            FROM marts.mart_backlog_current_aging
            GROUP BY 1, 2
            ORDER BY 3 DESC
            LIMIT 15
            """
        ).fetchdf()

        sla_perf = conn.execute(
            """
            SELECT *
            FROM marts.mart_sla_performance
            ORDER BY total_requests DESC
            LIMIT 40
            """
        ).fetchdf()

        borough_perf = conn.execute("SELECT * FROM marts.mart_geo_borough_performance").fetchdf()
        geo_zip_df = conn.execute("SELECT * FROM marts.mart_geographic_summary").fetchdf()
        recurrence_df = conn.execute("SELECT * FROM marts.mart_geo_zip_recurrence").fetchdf()
        cohort_df = conn.execute("SELECT * FROM marts.mart_statistical_cohort").fetchdf()

        # Optional Phase 08 forecast tables (present when run_forecasting.py has been executed)
        existing_tables = {
            row[0]
            for row in conn.execute(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'marts'"
            ).fetchall()
        }
        forecast_history = (
            conn.execute(
                "SELECT * FROM marts.mart_forecast_daily_series ORDER BY request_date DESC LIMIT 120"
            )
            .fetchdf()
            .sort_values("request_date")
            if "mart_forecast_daily_series" in existing_tables
            else pd.DataFrame()
        )
        forecast_90d = (
            conn.execute("SELECT * FROM marts.mart_demand_forecast ORDER BY forecast_date").fetchdf()
            if "mart_demand_forecast" in existing_tables
            else pd.DataFrame()
        )
        forecast_backtest = (
            conn.execute("SELECT * FROM marts.mart_forecast_backtest_summary ORDER BY mean_wape_pct").fetchdf()
            if "mart_forecast_backtest_summary" in existing_tables
            else pd.DataFrame()
        )

    # Enrich agency performance with Case-Mix O/E ratio and Workload Pressure Index
    casemix_df = compute_casemix_adjusted_agency_benchmark(cohort_df, min_agency_closed=10)
    pressure_df = compute_workload_pressure_index(agency_perf)
    agency_enriched = agency_perf.merge(
        casemix_df[["agency_code", "expected_casemix_hours", "oe_ratio"]]
        if not casemix_df.empty
        else pd.DataFrame(columns=["agency_code", "expected_casemix_hours", "oe_ratio"]),
        on="agency_code",
        how="left",
    ).merge(
        pressure_df[["agency_code", "prioritization_index_0_100", "pressure_tier"]]
        if not pressure_df.empty
        else pd.DataFrame(columns=["agency_code", "prioritization_index_0_100", "pressure_tier"]),
        on="agency_code",
        how="left",
    )

    # Top 5 agencies Kaplan-Meier survival curves
    top5_agencies = cohort_df["agency_code"].value_counts().head(5).index.tolist() if not cohort_df.empty else []
    km_curves: dict[str, list[dict[str, Any]]] = {}
    km_summaries: list[dict[str, Any]] = []
    for ag in top5_agencies:
        sub = cohort_df.loc[cohort_df["agency_code"] == ag]
        curve = kaplan_meier_curve(sub["observed_duration_hours"], sub["event_observed"])
        km_curves[ag] = _sample_km_curve(curve, max_hours=168.0, step_hours=6.0)
        summ = estimate_km_summary(sub["observed_duration_hours"], sub["event_observed"])
        summ["agency_code"] = ag
        km_summaries.append(summ)

    hotspots_df = identify_zip_hotspots(geo_zip_df, min_requests=50)
    recurrence_top = summarize_recurrence_hotspots(recurrence_df, top_n=20)

    bundle: dict[str, Any] = {
        "meta": {
            "exported_at_utc": datetime.now(tz=UTC).isoformat(),
            "project": "Civic Watch (DA03 - Public Service Operations Intelligence)",
            "source_datasets": ["erm2-nwe9", "cs9t-e3x8"],
            "disclaimer": "Independent analytical simulation using public NYC Open Data. Not an official NYC government performance assessment.",
        },
        "executive_kpis": _clean_records(kpi_row)[0] if not kpi_row.empty else {},
        "sla_coverage_breakdown": _clean_records(sla_status_df),
        "demand_daily": _clean_records(demand_daily),
        "problem_pareto": _clean_records(problem_pareto),
        "agency_performance": _clean_records(agency_enriched),
        "backlog_city_daily": _clean_records(backlog_city_daily),
        "backlog_agency_daily": _clean_records(backlog_agency_daily),
        "aging_buckets": _clean_records(aging_buckets),
        "aging_top_problems": _clean_records(aging_top_problems),
        "sla_performance": _clean_records(sla_perf),
        "borough_performance": _clean_records(borough_perf),
        "zip_hotspots": _clean_records(hotspots_df.head(100)) if not hotspots_df.empty else [],
        "recurrence_top": _clean_records(recurrence_top),
        "survival_top_agencies": top5_agencies,
        "survival_curves": km_curves,
        "survival_summaries": km_summaries,
        "forecast_history": _clean_records(forecast_history),
        "forecast_90d": _clean_records(forecast_90d),
        "forecast_backtest": _clean_records(forecast_backtest),
    }

    json_output_path.parent.mkdir(parents=True, exist_ok=True)
    json_output_path.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    logger.info("Exported web dashboard JSON bundle to %s", json_output_path)

    if csv_export_dir is not None:
        csv_export_dir.mkdir(parents=True, exist_ok=True)
        for name, df_obj in [
            ("demand_daily.csv", demand_daily),
            ("agency_performance.csv", agency_enriched),
            ("backlog_city_daily.csv", backlog_city_daily),
            ("sla_performance.csv", sla_perf),
            ("borough_performance.csv", borough_perf),
            ("forecast_90d.csv", forecast_90d),
        ]:
            if not df_obj.empty:
                df_obj.to_csv(csv_export_dir / name, index=False)
        logger.info("Exported curated CSV tables to %s", csv_export_dir)

    return bundle
