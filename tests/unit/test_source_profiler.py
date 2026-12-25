"""Unit tests for Phase 01 source discovery and profiling helpers."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from da03.ingestion.source_profiler import SocrataSourceProfiler, validate_configured_fields


def test_validate_configured_fields_passes_when_all_present() -> None:
    live_columns = [
        {"fieldName": "unique_key"},
        {"fieldName": "created_date"},
        {"fieldName": "descriptor_2"},
        {"fieldName": ":@computed_region_ignored"},
    ]
    result = validate_configured_fields(
        dataset_id="erm2-nwe9",
        configured_fields=["unique_key", "created_date", "descriptor_2"],
        live_columns=live_columns,
    )
    assert result.is_valid
    assert result.missing_fields == []
    assert ":@computed_region_ignored" not in result.live_fields


def test_validate_configured_fields_detects_schema_drift() -> None:
    live_columns = [{"fieldName": "unique_key"}, {"fieldName": "descriptor_2"}]
    result = validate_configured_fields(
        dataset_id="erm2-nwe9",
        configured_fields=["unique_key", "additional_details"],
        live_columns=live_columns,
    )
    assert not result.is_valid
    assert result.missing_fields == ["additional_details"]
    assert result.extra_fields == ["descriptor_2"]


def test_fetch_sample_serializes_nested_fields_and_fills_missing(monkeypatch: Any) -> None:
    profiler = SocrataSourceProfiler()
    fake_records = [
        {
            "unique_key": "123",
            "location": {"type": "Point", "coordinates": [-73.98, 40.75]},
        }
    ]
    monkeypatch.setattr(profiler, "_get_json", lambda url, params=None: fake_records)

    df = profiler.fetch_sample(
        endpoint="https://example.org/resource.json",
        select_fields=["unique_key", "descriptor_2", "location"],
        limit=10,
    )
    assert list(df.columns) == ["unique_key", "descriptor_2", "location"]
    assert pd.isna(df.loc[0, "descriptor_2"])
    assert isinstance(df.loc[0, "location"], str)
    assert '"Point"' in df.loc[0, "location"]


def test_save_parquet_writes_readable_file(tmp_path: Path) -> None:
    df = pd.DataFrame({"unique_key": ["1", "2"], "agency": ["NYPD", "HPD"]})
    out = SocrataSourceProfiler.save_parquet(df, tmp_path / "nested" / "sample.parquet")
    assert out.exists()
    loaded = pd.read_parquet(out)
    assert len(loaded) == 2
