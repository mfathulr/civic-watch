"""End-to-end ingestion orchestration for NYC 311 Service Requests and Official SLA."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Literal

import pandas as pd

from da03.config.settings import ProjectSettings, load_yaml_config
from da03.ingestion.snapshot_store import (
    IngestionMetadataTracker,
    IngestionRunRecord,
    SnapshotArtifact,
    write_partitioned_service_requests,
    write_sla_snapshot,
)
from da03.ingestion.soda_client import SodaApiClient
from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)

IngestionMode = Literal["initial", "incremental", "reconcile"]
SCHEMA_VERSION = "v1.0"


def resolve_date_window(
    mode: IngestionMode,
    start_date: str | None,
    end_date: str | None,
    last_successful_end: str | None,
    overlap_days: int = 7,
    default_window_months: int = 12,
    today: date | None = None,
) -> tuple[str, str]:
    """Resolve [start_iso, end_iso) extraction window based on ingestion mode."""
    ref_today = today if today is not None else datetime.now(tz=UTC).date()
    resolved_end = end_date if end_date is not None else ref_today.isoformat()

    if start_date is not None:
        resolved_start = start_date
    elif mode == "incremental" and last_successful_end is not None:
        last_dt = date.fromisoformat(last_successful_end[:10])
        resolved_start = (last_dt - timedelta(days=overlap_days)).isoformat()
    else:
        resolved_start = (ref_today - timedelta(days=default_window_months * 30)).isoformat()

    start_iso = f"{resolved_start[:10]}T00:00:00.000"
    end_iso = f"{resolved_end[:10]}T00:00:00.000"
    if start_iso >= end_iso:
        raise ValueError(f"Invalid extraction window: start ({start_iso}) must be before end ({end_iso})")
    return start_iso, end_iso


class IngestionPipeline:
    """Orchestrates reproducible initial, incremental, and reconciliation ingestion runs."""

    def __init__(
        self,
        settings: ProjectSettings | None = None,
        client: SodaApiClient | None = None,
        db_manager: DuckDBManager | None = None,
    ) -> None:
        self.settings = settings if settings is not None else ProjectSettings.from_files()
        cfg_dir = self.settings.project_root / "config"
        self.sources_cfg = load_yaml_config("data_sources.yaml", config_dir=cfg_dir)["sources"]
        self.ingestion_cfg = load_yaml_config("ingestion.yaml", config_dir=cfg_dir)["ingestion"]

        self.db_manager = (
            db_manager
            if db_manager is not None
            else DuckDBManager(self.settings.resolved_db_path, schemas=self.settings.database.schemas)
        )
        self.db_manager.initialize()
        self.tracker = IngestionMetadataTracker(self.db_manager)

        self.client = (
            client
            if client is not None
            else SodaApiClient(
                app_token=self.settings.nyc_open_data_app_token,
                timeout_seconds=float(self.ingestion_cfg["request_timeout_seconds"]),
                max_retries=int(self.ingestion_cfg["max_retries"]),
                backoff_base_seconds=float(self.ingestion_cfg["backoff_base_seconds"]),
                rate_limit_sleep_seconds=float(self.ingestion_cfg["rate_limit_sleep_seconds"]),
            )
        )

    def ingest_service_requests(
        self,
        mode: IngestionMode = "initial",
        start_date: str | None = None,
        end_date: str | None = None,
        batch_size: int | None = None,
        max_pages: int | None = None,
    ) -> list[SnapshotArtifact]:
        """Extract NYC 311 service requests into partitioned Parquet snapshots and record metadata."""
        sr_cfg = self.sources_cfg["nyc_311_service_requests"]
        dataset_id = str(sr_cfg["dataset_id"])
        endpoint = str(sr_cfg["endpoint"])
        select_fields = list(sr_cfg["field_mapping"].keys())

        last_end = self.tracker.get_last_successful_end_date(dataset_id)
        start_iso, end_iso = resolve_date_window(
            mode=mode,
            start_date=start_date,
            end_date=end_date,
            last_successful_end=last_end,
            overlap_days=int(self.ingestion_cfg["overlap_window_days"]),
            default_window_months=int(self.ingestion_cfg["development_window_months"]),
        )
        effective_batch_size = batch_size if batch_size is not None else int(self.ingestion_cfg["batch_size"])

        run_id = f"sr_{mode}_{datetime.now(tz=UTC).strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:6]}"
        started_at = datetime.now(tz=UTC).replace(tzinfo=None)
        logger.info(
            "Starting %s ingestion run=%s for %s window=[%s, %s)",
            mode,
            run_id,
            dataset_id,
            start_iso,
            end_iso,
        )

        try:
            pages = list(
                self.client.iter_service_request_pages(
                    endpoint=endpoint,
                    select_fields=select_fields,
                    start_iso=start_iso,
                    end_iso=end_iso,
                    batch_size=effective_batch_size,
                    max_pages=max_pages,
                )
            )
            combined = pd.concat(pages, ignore_index=True) if pages else pd.DataFrame(columns=select_fields)
            if not combined.empty:
                before_dedup = len(combined)
                combined = combined.drop_duplicates(subset=["unique_key"], keep="last").reset_index(drop=True)
                if len(combined) != before_dedup:
                    logger.info("Deduplicated %d duplicate rows within run=%s", before_dedup - len(combined), run_id)

            raw_dir = self.settings.resolve_path(self.settings.paths.raw_dir)
            artifacts = write_partitioned_service_requests(combined, raw_dir=raw_dir, run_id=run_id)
            completed_at = datetime.now(tz=UTC).replace(tzinfo=None)

            if artifacts:
                for idx, art in enumerate(artifacts, start=1):
                    part_run_id = run_id if len(artifacts) == 1 else f"{run_id}_p{idx:02d}"
                    self.tracker.record_run(
                        IngestionRunRecord(
                            run_id=part_run_id,
                            source_dataset_id=dataset_id,
                            ingestion_mode=mode,
                            extraction_started_at=started_at,
                            extraction_completed_at=completed_at,
                            requested_date_start=start_iso,
                            requested_date_end=end_iso,
                            record_count=art.record_count,
                            file_path=str(art.file_path),
                            file_checksum=art.file_checksum,
                            ingestion_status="SUCCEEDED",
                            schema_version=SCHEMA_VERSION,
                        )
                    )
            else:
                self.tracker.record_run(
                    IngestionRunRecord(
                        run_id=run_id,
                        source_dataset_id=dataset_id,
                        ingestion_mode=mode,
                        extraction_started_at=started_at,
                        extraction_completed_at=completed_at,
                        requested_date_start=start_iso,
                        requested_date_end=end_iso,
                        record_count=0,
                        file_path=None,
                        file_checksum=None,
                        ingestion_status="SUCCEEDED",
                        schema_version=SCHEMA_VERSION,
                    )
                )

            logger.info(
                "Completed run=%s: %d total rows across %d partition snapshot(s).",
                run_id,
                len(combined),
                len(artifacts),
            )
            return artifacts
        except Exception:
            failed_at = datetime.now(tz=UTC).replace(tzinfo=None)
            self.tracker.record_run(
                IngestionRunRecord(
                    run_id=run_id,
                    source_dataset_id=dataset_id,
                    ingestion_mode=mode,
                    extraction_started_at=started_at,
                    extraction_completed_at=failed_at,
                    requested_date_start=start_iso,
                    requested_date_end=end_iso,
                    record_count=0,
                    file_path=None,
                    file_checksum=None,
                    ingestion_status="FAILED",
                    schema_version=SCHEMA_VERSION,
                )
            )
            logger.exception("Ingestion run=%s failed; recorded FAILED status in raw_meta.ingestion_runs.", run_id)
            raise

    def ingest_sla(self, mode: IngestionMode = "initial") -> SnapshotArtifact:
        """Extract Official 311 SLA dataset to an immutable Parquet snapshot and record metadata."""
        sla_cfg = self.sources_cfg["nyc_311_sla"]
        dataset_id = str(sla_cfg["dataset_id"])
        endpoint = str(sla_cfg["endpoint"])
        select_fields = list(sla_cfg["field_mapping"].keys())

        run_id = f"sla_{mode}_{datetime.now(tz=UTC).strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:6]}"
        started_at = datetime.now(tz=UTC).replace(tzinfo=None)
        logger.info("Starting %s SLA ingestion run=%s for %s", mode, run_id, dataset_id)

        try:
            df = self.client.fetch_sla_table(endpoint=endpoint, select_fields=select_fields, limit=10000)
            raw_dir = self.settings.resolve_path(self.settings.paths.raw_dir)
            artifact = write_sla_snapshot(df, raw_dir=raw_dir, run_id=run_id)
            completed_at = datetime.now(tz=UTC).replace(tzinfo=None)

            self.tracker.record_run(
                IngestionRunRecord(
                    run_id=run_id,
                    source_dataset_id=dataset_id,
                    ingestion_mode=mode,
                    extraction_started_at=started_at,
                    extraction_completed_at=completed_at,
                    requested_date_start=None,
                    requested_date_end=None,
                    record_count=artifact.record_count,
                    file_path=str(artifact.file_path),
                    file_checksum=artifact.file_checksum,
                    ingestion_status="SUCCEEDED",
                    schema_version=SCHEMA_VERSION,
                )
            )
            return artifact
        except Exception:
            failed_at = datetime.now(tz=UTC).replace(tzinfo=None)
            self.tracker.record_run(
                IngestionRunRecord(
                    run_id=run_id,
                    source_dataset_id=dataset_id,
                    ingestion_mode=mode,
                    extraction_started_at=started_at,
                    extraction_completed_at=failed_at,
                    requested_date_start=None,
                    requested_date_end=None,
                    record_count=0,
                    file_path=None,
                    file_checksum=None,
                    ingestion_status="FAILED",
                    schema_version=SCHEMA_VERSION,
                )
            )
            logger.exception("SLA ingestion run=%s failed; recorded FAILED status.", run_id)
            raise
