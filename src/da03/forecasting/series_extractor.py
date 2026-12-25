"""Lightweight server-side aggregate time-series extractor for NYC 311 workload forecasting."""

from __future__ import annotations

import logging
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pandas as pd

from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def fetch_citywide_daily_demand_series(
    endpoint: str,
    months: int = 24,
    end_date: str | None = None,
    app_token: str | None = None,
    timeout_seconds: float = 60.0,
) -> pd.DataFrame:
    """Fetch daily citywide NYC 311 request counts via SODA server-side aggregation.

    Returns a gap-filled daily DataFrame with columns ['request_date', 'total_requests'].
    """
    ref_end = date.fromisoformat(end_date) if end_date else (datetime.now(tz=UTC).date() - timedelta(days=1))
    ref_start = ref_end - timedelta(days=months * 30)

    headers = {"Accept": "application/json"}
    if app_token:
        headers["X-App-Token"] = app_token

    params = {
        "$select": "date_trunc_ymd(created_date) AS request_date, count(*) AS total_requests",
        "$where": (
            f"created_date >= '{ref_start.isoformat()}T00:00:00.000' "
            f"AND created_date < '{ref_end.isoformat()}T00:00:00.000'"
        ),
        "$group": "date_trunc_ymd(created_date)",
        "$order": "request_date ASC",
        "$limit": 5000,
    }

    with httpx.Client(timeout=timeout_seconds, headers=headers, follow_redirects=True) as client:
        resp = client.get(endpoint, params=params)
        resp.raise_for_status()
        records = resp.json()

    if not records:
        return pd.DataFrame(columns=["request_date", "total_requests"])

    df = pd.DataFrame(records)
    df["request_date"] = pd.to_datetime(df["request_date"]).dt.normalize()
    df["total_requests"] = pd.to_numeric(df["total_requests"], errors="coerce").fillna(0).astype(int)

    full_idx = pd.date_range(df["request_date"].min(), df["request_date"].max(), freq="D")
    df = (
        df.set_index("request_date")
        .reindex(full_idx, fill_value=0)
        .rename_axis("request_date")
        .reset_index()
    )
    logger.info(
        "Fetched %d daily observations [%s to %s] from %s",
        len(df),
        df["request_date"].min().date(),
        df["request_date"].max().date(),
        endpoint,
    )
    return df


def persist_daily_series_to_duckdb(
    df: pd.DataFrame,
    db_manager: DuckDBManager,
    parquet_path: Path | None = None,
) -> int:
    """Persist daily demand series to marts.mart_forecast_daily_series and optional Parquet."""
    db_manager.initialize()
    if parquet_path is not None:
        parquet_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_parquet(parquet_path, index=False)

    with db_manager.connect(read_only=False) as conn:
        conn.register("_tmp_daily_series", df)
        conn.execute(
            """
            CREATE OR REPLACE TABLE marts.mart_forecast_daily_series AS
            SELECT
                CAST(request_date AS DATE) AS request_date,
                CAST(total_requests AS BIGINT) AS total_requests
            FROM _tmp_daily_series
            ORDER BY request_date
            """
        )
        conn.unregister("_tmp_daily_series")
        count = int(conn.execute("SELECT COUNT(*) FROM marts.mart_forecast_daily_series").fetchone()[0])
    return count
