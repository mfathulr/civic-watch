"""Unit tests for Civic Watch configuration loading and validation."""

from __future__ import annotations

from pathlib import Path

import pytest

from src.config.settings import ProjectSettings, load_all_configs, load_yaml_config


def test_load_all_configs_returns_expected_sections(repo_root: Path) -> None:
    configs = load_all_configs(config_dir=repo_root / "config")
    assert set(configs.keys()) == {
        "project",
        "data_sources",
        "ingestion",
        "quality_rules",
        "metrics",
    }
    assert configs["data_sources"]["sources"]["nyc_311_service_requests"]["dataset_id"] == "erm2-nwe9"
    assert configs["data_sources"]["sources"]["nyc_311_sla"]["dataset_id"] == "cs9t-e3x8"


def test_load_yaml_config_missing_file_raises(repo_root: Path) -> None:
    with pytest.raises(FileNotFoundError):
        load_yaml_config("nonexistent.yaml", config_dir=repo_root / "config")


def test_project_settings_from_files(repo_root: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CIVIC_WATCH_DB_PATH", raising=False)
    monkeypatch.delenv("CIVIC_WATCH_LOG_LEVEL", raising=False)

    settings = ProjectSettings.from_files(project_root=repo_root, load_env=False)
    assert settings.project.code == "CIVIC_WATCH"
    assert settings.log_level == "INFO"
    assert settings.resolved_db_path == repo_root / "database" / "civic_watch.duckdb"
    assert "raw_meta" in settings.database.schemas
    assert "marts" in settings.database.schemas


def test_project_settings_env_override(repo_root: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CIVIC_WATCH_DB_PATH", "database/custom.duckdb")
    monkeypatch.setenv("CIVIC_WATCH_LOG_LEVEL", "debug")

    settings = ProjectSettings.from_files(project_root=repo_root, load_env=False)
    assert settings.resolved_db_path == repo_root / "database" / "custom.duckdb"
    assert settings.log_level == "DEBUG"
