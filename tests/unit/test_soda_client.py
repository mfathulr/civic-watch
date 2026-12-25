"""Unit tests for SODA API client keyset pagination and normalization."""

from __future__ import annotations

from typing import Any

import pytest

from da03.ingestion.soda_client import (
    SodaApiClient,
    build_keyset_where_clause,
    normalize_records_to_dataframe,
)


def test_build_keyset_where_clause_initial_and_cursor() -> None:
    initial = build_keyset_where_clause("2026-12-01T00:00:00.000", "2026-12-02T00:00:00.000")
    assert initial == (
        "created_date >= '2026-12-01T00:00:00.000' AND created_date < '2026-12-02T00:00:00.000'"
    )

    next_page = build_keyset_where_clause(
        "2026-12-01T00:00:00.000",
        "2026-12-02T00:00:00.000",
        last_created_date="2026-12-01T10:00:00.000",
        last_unique_key="999001",
    )
    assert "(created_date > '2026-12-01T10:00:00.000' OR " in next_page
    assert "(created_date = '2026-12-01T10:00:00.000' AND unique_key > '999001'))" in next_page


def test_iter_service_request_pages_advances_cursor_across_pages(monkeypatch: Any) -> None:
    client = SodaApiClient(rate_limit_sleep_seconds=0.0)
    calls: list[dict[str, Any]] = []

    pages = [
        [
            {"unique_key": "100", "created_date": "2026-12-01T01:00:00.000"},
            {"unique_key": "101", "created_date": "2026-12-01T01:00:00.000"},
        ],
        [
            {"unique_key": "102", "created_date": "2026-12-01T02:00:00.000"},
        ],
    ]

    def fake_get_json(url: str, params: dict[str, Any]) -> list[dict[str, Any]]:
        calls.append(params)
        return pages[len(calls) - 1]

    monkeypatch.setattr(client, "_get_json", fake_get_json)

    fetched = list(
        client.iter_service_request_pages(
            endpoint="https://example.org/erm2-nwe9.json",
            select_fields=["unique_key", "created_date"],
            start_iso="2026-12-01T00:00:00.000",
            end_iso="2026-12-02T00:00:00.000",
            batch_size=2,
        )
    )
    assert len(fetched) == 2
    assert sum(len(df) for df in fetched) == 3
    assert "unique_key > '101'" in calls[1]["$where"]


def test_iter_service_request_pages_requires_cursor_fields() -> None:
    client = SodaApiClient()
    with pytest.raises(ValueError, match="created_date"):
        list(
            client.iter_service_request_pages(
                endpoint="https://example.org/erm2-nwe9.json",
                select_fields=["unique_key"],
                start_iso="2026-12-01T00:00:00.000",
                end_iso="2026-12-02T00:00:00.000",
            )
        )


def test_normalize_records_handles_empty_and_nested() -> None:
    empty_df = normalize_records_to_dataframe([], ["unique_key", "location"])
    assert empty_df.empty
    assert list(empty_df.columns) == ["unique_key", "location"]

    df = normalize_records_to_dataframe(
        [{"unique_key": "1", "location": {"type": "Point", "coordinates": [-73.9, 40.7]}}],
        ["unique_key", "descriptor_2", "location"],
    )
    assert df.loc[0, "unique_key"] == "1"
    assert isinstance(df.loc[0, "location"], str)
