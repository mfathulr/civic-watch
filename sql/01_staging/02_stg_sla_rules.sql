-- Purpose: Standardize, parse numeric SLA durations, and deduplicate Official 311 SLA rules.
-- Source: data/raw/sla/sla_snapshot_*.parquet
-- Target: staging.stg_sla_rules
-- Grain: One row per unique normalized (agency_name_norm, problem_norm, problem_detail_norm, additional_details_norm).

CREATE OR REPLACE TABLE staging.stg_sla_rules AS
WITH raw_sla AS (
    SELECT
        NULLIF(TRIM(CAST(agency AS VARCHAR)), '') AS agency_name,
        NULLIF(TRIM(CAST(problem AS VARCHAR)), '') AS problem,
        NULLIF(TRIM(CAST(problem_details AS VARCHAR)), '') AS problem_detail,
        NULLIF(TRIM(CAST(additional_details AS VARCHAR)), '') AS additional_details,
        TRIM(COALESCE(CAST(sla_days AS VARCHAR), '')) AS sla_text_raw,
        filename AS source_snapshot_file,
        REGEXP_EXTRACT(filename, '([0-9]{8}T[0-9]{6}Z)', 1) AS snapshot_run_ts
    FROM read_parquet(
        'data/raw/sla/sla_snapshot_*.parquet',
        filename = true,
        union_by_name = true
    )
),
latest_snapshot AS (
    SELECT MAX(snapshot_run_ts) AS max_ts
    FROM raw_sla
),
parsed AS (
    SELECT
        r.agency_name,
        r.problem,
        r.problem_detail,
        r.additional_details,
        UPPER(TRIM(COALESCE(r.agency_name, ''))) AS agency_name_norm,
        UPPER(TRIM(COALESCE(r.problem, ''))) AS problem_norm,
        UPPER(TRIM(COALESCE(r.problem_detail, ''))) AS problem_detail_norm,
        UPPER(TRIM(COALESCE(r.additional_details, ''))) AS additional_details_norm,
        r.sla_text_raw,
        CASE
            WHEN LOWER(r.sla_text_raw) LIKE '%not managed%' THEN 'NOT_MANAGED'
            WHEN REGEXP_MATCHES(LOWER(r.sla_text_raw), '^[0-9]+(\.[0-9]+)?\s*days?$') THEN 'NUMERIC_DAYS'
            WHEN REGEXP_MATCHES(LOWER(r.sla_text_raw), '^[0-9]+(\.[0-9]+)?\s*hours?$') THEN 'NUMERIC_HOURS'
            ELSE 'UNPARSEABLE'
        END AS sla_rule_type,
        CASE
            WHEN REGEXP_MATCHES(LOWER(r.sla_text_raw), '^[0-9]+(\.[0-9]+)?\s*days?$')
            THEN TRY_CAST(REGEXP_EXTRACT(LOWER(r.sla_text_raw), '^([0-9]+(\.[0-9]+)?)', 1) AS DOUBLE)
            WHEN REGEXP_MATCHES(LOWER(r.sla_text_raw), '^[0-9]+(\.[0-9]+)?\s*hours?$')
            THEN TRY_CAST(REGEXP_EXTRACT(LOWER(r.sla_text_raw), '^([0-9]+(\.[0-9]+)?)', 1) AS DOUBLE) / 24.0
            ELSE NULL
        END AS official_sla_days,
        r.source_snapshot_file,
        r.snapshot_run_ts
    FROM raw_sla r
    INNER JOIN latest_snapshot l
        ON r.snapshot_run_ts = l.max_ts
),
deduplicated AS (
    SELECT
        agency_name,
        problem,
        problem_detail,
        additional_details,
        agency_name_norm,
        problem_norm,
        problem_detail_norm,
        additional_details_norm,
        sla_text_raw,
        sla_rule_type,
        official_sla_days,
        source_snapshot_file,
        snapshot_run_ts,
        ROW_NUMBER() OVER (
            PARTITION BY agency_name_norm, problem_norm, problem_detail_norm, additional_details_norm
            ORDER BY
                CASE WHEN official_sla_days IS NOT NULL THEN 0 ELSE 1 END ASC,
                official_sla_days ASC NULLS LAST,
                sla_text_raw ASC
        ) AS rn
    FROM parsed
)
SELECT
    MD5(CONCAT_WS('|', agency_name_norm, problem_norm, problem_detail_norm, additional_details_norm)) AS sla_rule_key,
    agency_name,
    problem,
    problem_detail,
    additional_details,
    agency_name_norm,
    problem_norm,
    problem_detail_norm,
    additional_details_norm,
    sla_text_raw,
    sla_rule_type,
    official_sla_days,
    CASE
        WHEN official_sla_days IS NOT NULL THEN official_sla_days * 24.0
        ELSE NULL
    END AS official_sla_hours,
    source_snapshot_file,
    snapshot_run_ts
FROM deduplicated
WHERE rn = 1;
