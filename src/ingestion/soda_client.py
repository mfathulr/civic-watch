"""Production Socrata SODA API client with deterministic keyset pagination and retries."""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Iterator
from typing import Any

import httpx
import pandas as pd

logger = logging.getLogger(__name__)


def _escape_soql_literal(value: str) -> str:
    """Escape single quotes for SoQL string literals."""
    return value.replace("'", "''")


def build_keyset_where_clause(
    start_iso: str,
    end_iso: str,
    last_created_date: str | None = None,
    last_unique_key: str | None = None,
) -> str:
    """Build a deterministic SoQL WHERE clause using (created_date, unique_key) cursor."""
    start_esc = _escape_soql_literal(start_iso)
    end_esc = _escape_soql_literal(end_iso)
    base = f"created_date >= '{start_esc}' AND created_date < '{end_esc}'"
    if last_created_date is None or last_unique_key is None:
        return base

    ts_esc = _escape_soql_literal(last_created_date)
    key_esc = _escape_soql_literal(last_unique_key)
    cursor = (
        f"(created_date > '{ts_esc}' OR "
        f"(created_date = '{ts_esc}' AND unique_key > '{key_esc}'))"
    )
    return f"{base} AND {cursor}"


def normalize_records_to_dataframe(
    records: list[dict[str, Any]],
    select_fields: list[str],
) -> pd.DataFrame:
    """Convert raw SODA JSON records to a schema-aligned DataFrame."""
    if not records:
        return pd.DataFrame(columns=select_fields)

    df = pd.DataFrame(records)
    for col in select_fields:
        if col not in df.columns:
            df[col] = None
    for col in select_fields:
        if df[col].apply(lambda v: isinstance(v, (dict, list))).any():
            df[col] = df[col].apply(
                lambda v: json.dumps(v) if isinstance(v, (dict, list)) else v
            )
    return df[select_fields]


class SodaApiClient:
    """HTTP client for NYC Open Data Socrata SODA API with retries and keyset pagination."""

    def __init__(
        self,
        app_token: str | None = None,
        timeout_seconds: float = 60.0,
        max_retries: int = 5,
        backoff_base_seconds: float = 2.0,
        rate_limit_sleep_seconds: float = 0.25,
    ) -> None:
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_base_seconds = backoff_base_seconds
        self.rate_limit_sleep_seconds = rate_limit_sleep_seconds
        self._headers: dict[str, str] = {"Accept": "application/json"}
        if app_token:
            self._headers["X-App-Token"] = app_token

    def _get_json(self, url: str, params: dict[str, Any]) -> list[dict[str, Any]]:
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
                    payload = response.json()
                    if not isinstance(payload, list):
                        raise TypeError(f"Expected JSON list from {url}, got {type(payload).__name__}")
                    return payload
            except (httpx.HTTPError, ValueError, TypeError) as exc:
                last_error = exc
                if attempt < self.max_retries:
                    sleep_s = self.backoff_base_seconds * (2 ** (attempt - 1))
                    logger.warning(
                        "SODA request failed (attempt %d/%d) for %s: %s. Retrying in %.1fs",
                        attempt,
                        self.max_retries,
                        url,
                        exc,
                        sleep_s,
                    )
                    time.sleep(sleep_s)
        raise RuntimeError(f"Failed to fetch {url} after {self.max_retries} attempts") from last_error

    def iter_service_request_pages(
        self,
        endpoint: str,
        select_fields: list[str],
        start_iso: str,
        end_iso: str,
        batch_size: int = 50000,
        max_pages: int | None = None,
    ) -> Iterator[pd.DataFrame]:
        """Yield DataFrame pages using deterministic keyset pagination on (created_date, unique_key)."""
        if "created_date" not in select_fields or "unique_key" not in select_fields:
            raise ValueError("select_fields must include 'created_date' and 'unique_key' for keyset pagination")

        last_created_date: str | None = None
        last_unique_key: str | None = None
        page_num = 0

        while True:
            if max_pages is not None and page_num >= max_pages:
                logger.info("Reached max_pages=%d cap; stopping pagination.", max_pages)
                break

            where_clause = build_keyset_where_clause(
                start_iso=start_iso,
                end_iso=end_iso,
                last_created_date=last_created_date,
                last_unique_key=last_unique_key,
            )
            params = {
                "$select": ",".join(select_fields),
                "$where": where_clause,
                "$order": "created_date ASC, unique_key ASC",
                "$limit": batch_size,
            }
            records = self._get_json(endpoint, params=params)
            if not records:
                break

            page_num += 1
            df = normalize_records_to_dataframe(records, select_fields)
            logger.info(
                "Fetched page %d (%d rows) for window [%s, %s)",
                page_num,
                len(df),
                start_iso,
                end_iso,
            )
            yield df

            if len(records) < batch_size:
                break

            last_row = records[-1]
            last_created_date = str(last_row["created_date"])
            last_unique_key = str(last_row["unique_key"])

            if self.rate_limit_sleep_seconds > 0:
                time.sleep(self.rate_limit_sleep_seconds)

    def fetch_sla_table(
        self,
        endpoint: str,
        select_fields: list[str],
        limit: int = 10000,
    ) -> pd.DataFrame:
        """Fetch the Official 311 SLA dataset."""
        params = {
            "$select": ",".join(select_fields),
            "$limit": limit,
        }
        records = self._get_json(endpoint, params=params)
        return normalize_records_to_dataframe(records, select_fields)
