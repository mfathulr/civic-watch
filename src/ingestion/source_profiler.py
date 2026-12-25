"""Source discovery and bounded profiling client for NYC Open Data (Socrata SODA API)."""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import pandas as pd

logger = logging.getLogger(__name__)

VIEWS_API_TEMPLATE = "https://data.cityofnewyork.us/api/views/{dataset_id}.json"


@dataclass(frozen=True)
class SchemaCheckResult:
    """Comparison between configured source fields and live Socrata API fields."""

    dataset_id: str
    configured_fields: list[str]
    live_fields: list[str]
    missing_fields: list[str]
    extra_fields: list[str]

    @property
    def is_valid(self) -> bool:
        return len(self.missing_fields) == 0


def validate_configured_fields(
    dataset_id: str,
    configured_fields: list[str],
    live_columns: list[dict[str, Any]],
) -> SchemaCheckResult:
    """Validate that all configured API fields exist in the live Socrata view metadata."""
    live_fields = [
        str(col["fieldName"])
        for col in live_columns
        if col.get("fieldName") and not str(col["fieldName"]).startswith(":@")
    ]
    live_set = set(live_fields)
    configured_set = set(configured_fields)
    missing = sorted(configured_set - live_set)
    extra = sorted(live_set - configured_set)
    return SchemaCheckResult(
        dataset_id=dataset_id,
        configured_fields=sorted(configured_fields),
        live_fields=sorted(live_fields),
        missing_fields=missing,
        extra_fields=extra,
    )


class SocrataSourceProfiler:
    """Lightweight read-only client for Phase 01 source discovery and bounded sampling."""

    def __init__(
        self,
        app_token: str | None = None,
        timeout_seconds: float = 60.0,
        max_retries: int = 3,
        backoff_base_seconds: float = 1.5,
    ) -> None:
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_base_seconds = backoff_base_seconds
        self._headers: dict[str, str] = {"Accept": "application/json"}
        if app_token:
            self._headers["X-App-Token"] = app_token

    def _get_json(self, url: str, params: dict[str, Any] | None = None) -> Any:
        last_error: Exception | None = None
        for attempt in range(1, self.max_retries + 1):
            try:
                with httpx.Client(
                    timeout=self.timeout_seconds,
                    headers=self._headers,
                    follow_redirects=True,
                ) as client:
                    response = client.get(url, params=params)
                    response.raise_for_status()
                    return response.json()
            except (httpx.HTTPError, ValueError) as exc:
                last_error = exc
                if attempt < self.max_retries:
                    sleep_s = self.backoff_base_seconds * (2 ** (attempt - 1))
                    logger.warning(
                        "Request failed (attempt %d/%d) for %s: %s. Retrying in %.1fs",
                        attempt,
                        self.max_retries,
                        url,
                        exc,
                        sleep_s,
                    )
                    time.sleep(sleep_s)
        raise RuntimeError(f"Failed to fetch {url} after {self.max_retries} attempts") from last_error

    def fetch_view_metadata(self, dataset_id: str) -> dict[str, Any]:
        """Fetch Socrata dataset view metadata including column definitions."""
        url = VIEWS_API_TEMPLATE.format(dataset_id=dataset_id)
        payload = self._get_json(url)
        rows_updated = payload.get("rowsUpdatedAt")
        rows_updated_iso = (
            datetime.fromtimestamp(rows_updated, tz=UTC).isoformat()
            if isinstance(rows_updated, (int, float))
            else None
        )
        columns = [
            {
                "fieldName": col.get("fieldName"),
                "name": col.get("name"),
                "dataTypeName": col.get("dataTypeName"),
                "description": col.get("description", ""),
            }
            for col in payload.get("columns", [])
            if col.get("fieldName") and not str(col.get("fieldName")).startswith(":@")
        ]
        return {
            "dataset_id": dataset_id,
            "name": payload.get("name"),
            "attribution": payload.get("attribution"),
            "category": payload.get("category"),
            "rows_updated_at": rows_updated_iso,
            "column_count": len(columns),
            "columns": columns,
        }

    def fetch_row_count(self, endpoint: str) -> int:
        """Fetch total row count from a SODA JSON endpoint."""
        result = self._get_json(endpoint, params={"$select": "count(*) AS row_count"})
        if not result or "row_count" not in result[0]:
            raise ValueError(f"Unexpected count(*) response from {endpoint}: {result}")
        return int(result[0]["row_count"])

    def fetch_date_bounds(self, endpoint: str, date_field: str) -> dict[str, str | None]:
        """Fetch min and max timestamp bounds for a given date column."""
        result = self._get_json(
            endpoint,
            params={"$select": f"min({date_field}) AS min_date, max({date_field}) AS max_date"},
        )
        row = result[0] if result else {}
        return {"min_date": row.get("min_date"), "max_date": row.get("max_date")}

    def fetch_sample(
        self,
        endpoint: str,
        select_fields: list[str],
        limit: int = 5000,
        order_by: str | None = None,
    ) -> pd.DataFrame:
        """Fetch a bounded sample of records as a normalized DataFrame."""
        params: dict[str, Any] = {
            "$select": ",".join(select_fields),
            "$limit": limit,
        }
        if order_by:
            params["$order"] = order_by

        records = self._get_json(endpoint, params=params)
        df = pd.DataFrame(records)
        for col in select_fields:
            if col not in df.columns:
                df[col] = None
        for col in df.columns:
            if df[col].apply(lambda v: isinstance(v, (dict, list))).any():
                df[col] = df[col].apply(
                    lambda v: json.dumps(v) if isinstance(v, (dict, list)) else v
                )
        return df[select_fields]

    @staticmethod
    def save_parquet(df: pd.DataFrame, output_path: Path) -> Path:
        """Persist a DataFrame to Parquet, creating parent directories if needed."""
        output_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_parquet(output_path, index=False)
        return output_path
