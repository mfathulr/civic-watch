"""Configuration loader combining YAML files and environment variables."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv
from pydantic import BaseModel, Field


def get_project_root() -> Path:
    """Resolve the repository root directory from this module's location."""
    return Path(__file__).resolve().parents[2]


def load_yaml_config(config_name: str, config_dir: Path | None = None) -> dict[str, Any]:
    """Load a YAML configuration file from the config directory.

    Args:
        config_name: File name (e.g., 'project.yaml' or 'project').
        config_dir: Optional override for the config directory path.

    Returns:
        Parsed YAML content as a dictionary.
    """
    base_dir = config_dir if config_dir is not None else get_project_root() / "config"
    filename = config_name if config_name.endswith(".yaml") else f"{config_name}.yaml"
    file_path = base_dir / filename
    if not file_path.exists():
        raise FileNotFoundError(f"Configuration file not found: {file_path}")

    with file_path.open("r", encoding="utf-8") as handle:
        data = yaml.safe_load(handle)

    if not isinstance(data, dict):
        raise TypeError(f"Configuration file must contain a YAML mapping: {file_path}")
    return data


class PathsConfig(BaseModel):
    data_root: str = "data"
    raw_dir: str = "data/raw"
    staging_dir: str = "data/staging"
    processed_dir: str = "data/processed"
    exports_dir: str = "data/exports"
    outputs_dir: str = "outputs"
    database_path: str = "database/civic_watch.duckdb"
    sql_dir: str = "sql"


class DatabaseConfig(BaseModel):
    schemas: list[str] = Field(
        default_factory=lambda: [
            "raw_meta",
            "staging",
            "intermediate",
            "dimensions",
            "facts",
            "marts",
            "validation",
        ]
    )


class ProjectMeta(BaseModel):
    code: str = "CIVIC_WATCH"
    name: str = "Public Service Operations Intelligence"
    version: str = "0.1.0"
    execution_strategy: str = "local-first"
    timezone: str = "America/New_York"


class ProjectSettings(BaseModel):
    """Validated runtime settings for Civic Watch."""

    project_root: Path
    project: ProjectMeta
    paths: PathsConfig
    database: DatabaseConfig
    log_level: str = "INFO"
    nyc_open_data_app_token: str | None = None

    @property
    def resolved_db_path(self) -> Path:
        db_path = Path(self.paths.database_path)
        return db_path if db_path.is_absolute() else self.project_root / db_path

    def resolve_path(self, relative_or_absolute: str) -> Path:
        path = Path(relative_or_absolute)
        return path if path.is_absolute() else self.project_root / path

    @classmethod
    def from_files(
        cls,
        project_root: Path | None = None,
        config_dir: Path | None = None,
        load_env: bool = True,
    ) -> ProjectSettings:
        root = project_root if project_root is not None else get_project_root()
        if load_env:
            load_dotenv(root / ".env")

        cfg_dir = config_dir if config_dir is not None else root / "config"
        raw = load_yaml_config("project.yaml", config_dir=cfg_dir)

        paths_cfg = PathsConfig(**raw.get("paths", {}))
        env_db_path = os.getenv("CIVIC_WATCH_DB_PATH")
        if env_db_path:
            paths_cfg.database_path = env_db_path

        return cls(
            project_root=root,
            project=ProjectMeta(**raw.get("project", {})),
            paths=paths_cfg,
            database=DatabaseConfig(**raw.get("database", {})),
            log_level=os.getenv("CIVIC_WATCH_LOG_LEVEL", "INFO").upper(),
            nyc_open_data_app_token=os.getenv("NYC_OPEN_DATA_APP_TOKEN") or None,
        )


def load_all_configs(config_dir: Path | None = None) -> dict[str, dict[str, Any]]:
    """Load all standard Civic Watch YAML configuration files."""
    names = ("project", "data_sources", "ingestion", "quality_rules", "metrics")
    return {name: load_yaml_config(name, config_dir=config_dir) for name in names}
