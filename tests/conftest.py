"""Shared Pytest fixtures for DA03 test suite."""

from __future__ import annotations

from pathlib import Path

import pytest


@pytest.fixture
def repo_root() -> Path:
    """Return the repository root directory."""
    return Path(__file__).resolve().parents[1]


@pytest.fixture
def temp_db_path(tmp_path: Path) -> Path:
    """Return an isolated temporary DuckDB database file path."""
    return tmp_path / "test_da03.duckdb"
