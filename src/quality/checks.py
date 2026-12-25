"""Staging execution and automated data quality checks for Civic Watch."""

from __future__ import annotations

import json
import logging
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from src.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)

DEFAULT_SR_GLOB = "data/raw/service_requests/year=*/month=*/snapshot_*.parquet"
DEFAULT_SLA_GLOB = "data/raw/sla/sla_snapshot_*.parquet"


@dataclass(frozen=True)
class QualityCheckResult:
    """Result of a single automated data quality assertion."""

    check_name: str
    status: str  # PASS, WARN, FAIL
    metric_value: float
    threshold_desc: str
    details: str


def run_staging_sql(
    db_manager: DuckDBManager,
    sql_dir: Path,
    sr_parquet_glob: str | None = None,
    sla_parquet_glob: str | None = None,
    export_staging_dir: Path | None = None,
) -> dict[str, int]:
    """Execute Phase 03 SQL staging scripts in DuckDB and optionally export staging Parquet."""
    db_manager.initialize()
    staging_dir = sql_dir / "01_staging"
    scripts = [
        staging_dir / "01_stg_service_requests.sql",
        staging_dir / "02_stg_sla_rules.sql",
        staging_dir / "03_stg_service_requests_sla_mapped.sql",
    ]

    with db_manager.connect(read_only=False) as conn:
        for script_path in scripts:
            sql_text = script_path.read_text(encoding="utf-8")
            if sr_parquet_glob is not None:
                sql_text = sql_text.replace(DEFAULT_SR_GLOB, sr_parquet_glob.replace("\\", "/"))
            if sla_parquet_glob is not None:
                sql_text = sql_text.replace(DEFAULT_SLA_GLOB, sla_parquet_glob.replace("\\", "/"))
            conn.execute(sql_text)
            logger.info("Executed staging SQL: %s", script_path.name)

        counts = {
            "stg_service_requests": int(
                conn.execute("SELECT COUNT(*) FROM staging.stg_service_requests").fetchone()[0]
            ),
            "stg_sla_rules": int(
                conn.execute("SELECT COUNT(*) FROM staging.stg_sla_rules").fetchone()[0]
            ),
            "stg_service_requests_enriched": int(
                conn.execute("SELECT COUNT(*) FROM staging.stg_service_requests_enriched").fetchone()[0]
            ),
        }

        if export_staging_dir is not None:
            export_staging_dir.mkdir(parents=True, exist_ok=True)
            sr_out = (export_staging_dir / "stg_service_requests_enriched.parquet").as_posix()
            sla_out = (export_staging_dir / "stg_sla_rules.parquet").as_posix()
            conn.execute(f"COPY staging.stg_service_requests_enriched TO '{sr_out}' (FORMAT PARQUET)")
            conn.execute(f"COPY staging.stg_sla_rules TO '{sla_out}' (FORMAT PARQUET)")
            logger.info("Exported validated staging Parquet files to %s", export_staging_dir)

    return counts


def run_data_quality_checks(
    db_manager: DuckDBManager,
    report_output_path: Path | None = None,
) -> dict[str, Any]:
    """Execute automated Phase 03 data quality checks and persist results to validation schema."""
    checked_at = datetime.now(tz=UTC).replace(tzinfo=None)
    checks: list[QualityCheckResult] = []

    with db_manager.connect(read_only=False) as conn:
        sr_total = int(conn.execute("SELECT COUNT(*) FROM staging.stg_service_requests").fetchone()[0])
        sr_distinct = int(
            conn.execute("SELECT COUNT(DISTINCT request_id) FROM staging.stg_service_requests").fetchone()[0]
        )
        sr_dups = sr_total - sr_distinct
        checks.append(
            QualityCheckResult(
                check_name="pk_uniqueness_service_requests",
                status="PASS" if sr_dups == 0 and sr_total > 0 else "FAIL",
                metric_value=float(sr_dups),
                threshold_desc="0 duplicate request_id rows and total > 0",
                details=f"total={sr_total}, distinct={sr_distinct}, duplicates={sr_dups}",
            )
        )

        sla_total = int(conn.execute("SELECT COUNT(*) FROM staging.stg_sla_rules").fetchone()[0])
        sla_distinct = int(
            conn.execute("SELECT COUNT(DISTINCT sla_rule_key) FROM staging.stg_sla_rules").fetchone()[0]
        )
        sla_dups = sla_total - sla_distinct
        checks.append(
            QualityCheckResult(
                check_name="pk_uniqueness_sla_rules",
                status="PASS" if sla_dups == 0 and sla_total > 0 else "FAIL",
                metric_value=float(sla_dups),
                threshold_desc="0 duplicate sla_rule_key rows and total > 0",
                details=f"total={sla_total}, distinct={sla_distinct}, duplicates={sla_dups}",
            )
        )

        missing_ids = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM staging.stg_service_requests
                WHERE request_id IS NULL
                   OR created_timestamp IS NULL
                   OR agency_code IS NULL
                   OR problem IS NULL
                """
            ).fetchone()[0]
        )
        checks.append(
            QualityCheckResult(
                check_name="missing_critical_identifiers",
                status="PASS" if missing_ids == 0 else "FAIL",
                metric_value=float(missing_ids),
                threshold_desc="0 rows missing request_id, created_timestamp, agency_code, or problem",
                details=f"missing_critical_rows={missing_ids}",
            )
        )

        pre_2020_rows = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM staging.stg_service_requests
                WHERE created_timestamp < TIMESTAMP '2020-01-01 00:00:00'
                """
            ).fetchone()[0]
        )
        checks.append(
            QualityCheckResult(
                check_name="timestamp_min_date_validity",
                status="PASS" if pre_2020_rows == 0 else "FAIL",
                metric_value=float(pre_2020_rows),
                threshold_desc="0 rows with created_timestamp before 2020-01-01",
                details=f"pre_2020_rows={pre_2020_rows}",
            )
        )

        neg_dur_rows = int(
            conn.execute(
                "SELECT COUNT(*) FROM staging.stg_service_requests WHERE has_negative_duration"
            ).fetchone()[0]
        )
        checks.append(
            QualityCheckResult(
                check_name="timestamp_ordering_non_negative",
                status="PASS" if neg_dur_rows == 0 else "WARN",
                metric_value=float(neg_dur_rows),
                threshold_desc="0 negative durations (WARN if source anomalies exist)",
                details=f"negative_duration_rows={neg_dur_rows} (resolution_hours set to NULL)",
            )
        )

        mismatch_rows = int(
            conn.execute(
                "SELECT COUNT(*) FROM staging.stg_service_requests WHERE has_status_closed_mismatch"
            ).fetchone()[0]
        )
        mismatch_pct = round(100.0 * mismatch_rows / sr_total, 2) if sr_total else 0.0
        checks.append(
            QualityCheckResult(
                check_name="status_vs_closed_timestamp_consistency",
                status="PASS" if mismatch_rows == 0 else "WARN",
                metric_value=float(mismatch_rows),
                threshold_desc="Track mismatches between status='Closed' and closed_timestamp",
                details=f"mismatch_rows={mismatch_rows} ({mismatch_pct}% of {sr_total})",
            )
        )

        valid_coords = int(
            conn.execute(
                "SELECT COUNT(*) FROM staging.stg_service_requests WHERE has_valid_coordinates"
            ).fetchone()[0]
        )
        valid_coords_pct = round(100.0 * valid_coords / sr_total, 2) if sr_total else 0.0
        checks.append(
            QualityCheckResult(
                check_name="coordinate_nyc_bounds_validity",
                status="PASS" if valid_coords_pct >= 90.0 else "WARN",
                metric_value=float(valid_coords_pct),
                threshold_desc=">= 90% records with valid NYC coordinates",
                details=f"valid_coords={valid_coords}/{sr_total} ({valid_coords_pct}%)",
            )
        )

        invalid_boroughs = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM staging.stg_service_requests
                WHERE borough NOT IN (
                    'BRONX', 'BROOKLYN', 'MANHATTAN', 'QUEENS', 'STATEN ISLAND', 'UNSPECIFIED'
                )
                """
            ).fetchone()[0]
        )
        checks.append(
            QualityCheckResult(
                check_name="borough_domain_validity",
                status="PASS" if invalid_boroughs == 0 else "FAIL",
                metric_value=float(invalid_boroughs),
                threshold_desc="0 unexpected borough values",
                details=f"invalid_borough_rows={invalid_boroughs}",
            )
        )

        unparseable_sla = int(
            conn.execute(
                "SELECT COUNT(*) FROM staging.stg_sla_rules WHERE sla_rule_type = 'UNPARSEABLE'"
            ).fetchone()[0]
        )
        checks.append(
            QualityCheckResult(
                check_name="sla_rule_parseability",
                status="PASS" if unparseable_sla == 0 else "FAIL",
                metric_value=float(unparseable_sla),
                threshold_desc="0 unparseable SLA text rules",
                details=f"unparseable_sla_rules={unparseable_sla}",
            )
        )

        enriched_total = int(
            conn.execute("SELECT COUNT(*) FROM staging.stg_service_requests_enriched").fetchone()[0]
        )
        row_diff = abs(enriched_total - sr_total)
        checks.append(
            QualityCheckResult(
                check_name="join_cardinality_reconciliation",
                status="PASS" if row_diff == 0 else "FAIL",
                metric_value=float(row_diff),
                threshold_desc="Exact 1:1 row count match between stg_service_requests and enriched",
                details=f"stg={sr_total}, enriched={enriched_total}, diff={row_diff}",
            )
        )

        case_variant_cols = (
            "problem",
            "problem_detail",
            "additional_details",
            "agency_code",
            "agency_name",
            "request_status",
            "borough",
        )
        variant_counts: dict[str, int] = {}
        for col_name in case_variant_cols:
            v_cnt = int(
                conn.execute(
                    f"""
                    SELECT COUNT(*) FROM (
                        SELECT UPPER(REGEXP_REPLACE(TRIM({col_name}), '\\s+', ' ', 'g')) AS norm_v
                        FROM staging.stg_service_requests
                        WHERE {col_name} IS NOT NULL
                        GROUP BY 1
                        HAVING COUNT(DISTINCT {col_name}) > 1
                    ) t
                    """
                ).fetchone()[0]
            )
            if v_cnt > 0:
                variant_counts[col_name] = v_cnt
        total_variants = sum(variant_counts.values())
        checks.append(
            QualityCheckResult(
                check_name="categorical_case_consistency",
                status="PASS" if total_variants == 0 else "FAIL",
                metric_value=float(total_variants),
                threshold_desc="0 case/whitespace variant duplicates across standardized categorical columns",
                details=f"variant_groups={total_variants} ({variant_counts if variant_counts else 'clean'})",
            )
        )

        sla_breakdown = conn.execute(
            """
            SELECT
                sla_mapping_status,
                COUNT(*) AS row_count,
                ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 2) AS pct_share
            FROM staging.stg_service_requests_enriched
            GROUP BY 1
            ORDER BY 2 DESC
            """
        ).fetchall()

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS validation.data_quality_checks (
                checked_at TIMESTAMP NOT NULL,
                check_name VARCHAR NOT NULL,
                status VARCHAR NOT NULL,
                metric_value DOUBLE,
                threshold_desc VARCHAR,
                details VARCHAR
            )
            """
        )
        for chk in checks:
            conn.execute(
                """
                INSERT INTO validation.data_quality_checks
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    checked_at,
                    chk.check_name,
                    chk.status,
                    chk.metric_value,
                    chk.threshold_desc,
                    chk.details,
                ],
            )

    failed_count = sum(1 for c in checks if c.status == "FAIL")
    warn_count = sum(1 for c in checks if c.status == "WARN")
    report: dict[str, Any] = {
        "checked_at_utc": checked_at.isoformat() + "Z",
        "overall_status": "FAIL" if failed_count > 0 else "PASS",
        "summary": {
            "total_checks": len(checks),
            "passed": sum(1 for c in checks if c.status == "PASS"),
            "warnings": warn_count,
            "failed": failed_count,
        },
        "sla_mapping_breakdown": [
            {"sla_mapping_status": row[0], "row_count": int(row[1]), "pct_share": float(row[2])}
            for row in sla_breakdown
        ],
        "checks": [asdict(c) for c in checks],
    }

    if report_output_path is not None:
        report_output_path.parent.mkdir(parents=True, exist_ok=True)
        report_output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        logger.info("Saved data quality report to %s", report_output_path)

    return report
