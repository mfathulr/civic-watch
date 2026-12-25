"""CLI entrypoint for Phase 02: Reproducible NYC 311 and Official SLA ingestion."""

from __future__ import annotations

import argparse
from typing import Literal

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings
from da03.ingestion.pipeline import IngestionPipeline


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Ingest NYC 311 and Official SLA raw Parquet snapshots.")
    parser.add_argument(
        "--source",
        choices=["service_requests", "sla", "all"],
        default="all",
        help="Target data source to ingest (default: all).",
    )
    parser.add_argument(
        "--mode",
        choices=["initial", "incremental", "reconcile"],
        default="initial",
        help="Ingestion mode (default: initial).",
    )
    parser.add_argument(
        "--start-date",
        default=None,
        help="Inclusive start date YYYY-MM-DD (optional; auto-resolved for incremental/default window).",
    )
    parser.add_argument(
        "--end-date",
        default=None,
        help="Exclusive end date YYYY-MM-DD (optional; defaults to today UTC).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=None,
        help="Override SODA page size (defaults to config/ingestion.yaml).",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=None,
        help="Optional cap on API pages fetched per run (useful for bounded smoke tests).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    pipeline = IngestionPipeline(settings=settings)
    mode: Literal["initial", "incremental", "reconcile"] = args.mode

    if args.source in ("sla", "all"):
        pipeline.ingest_sla(mode=mode)

    if args.source in ("service_requests", "all"):
        pipeline.ingest_service_requests(
            mode=mode,
            start_date=args.start_date,
            end_date=args.end_date,
            batch_size=args.batch_size,
            max_pages=args.max_pages,
        )


if __name__ == "__main__":
    main()
