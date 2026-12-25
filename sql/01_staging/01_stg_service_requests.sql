-- Purpose: Deduplicate raw NYC 311 Parquet snapshots across overlapping runs, standardize columns,
--          collapse case/whitespace variants (DEC-014), and flag data quality anomalies.
-- Source: data/raw/service_requests/year=*/month=*/snapshot_*.parquet
-- Target: staging.stg_service_requests
-- Grain: One row per unique service request (request_id) from the latest ingested snapshot.

CREATE OR REPLACE TABLE staging.stg_service_requests AS
WITH raw_union AS (
    SELECT
        TRIM(CAST(unique_key AS VARCHAR)) AS request_id,
        TRY_CAST(created_date AS TIMESTAMP) AS created_timestamp,
        TRY_CAST(closed_date AS TIMESTAMP) AS closed_timestamp,
        NULLIF(REGEXP_REPLACE(TRIM(CAST(status AS VARCHAR)), '\s+', ' ', 'g'), '') AS request_status,
        UPPER(NULLIF(REGEXP_REPLACE(TRIM(CAST(agency AS VARCHAR)), '\s+', ' ', 'g'), '')) AS agency_code,
        NULLIF(REGEXP_REPLACE(TRIM(CAST(agency_name AS VARCHAR)), '\s+', ' ', 'g'), '') AS agency_name,
        NULLIF(REGEXP_REPLACE(TRIM(CAST(complaint_type AS VARCHAR)), '\s+', ' ', 'g'), '') AS problem_clean,
        NULLIF(REGEXP_REPLACE(TRIM(CAST(descriptor AS VARCHAR)), '\s+', ' ', 'g'), '') AS problem_detail_clean,
        NULLIF(REGEXP_REPLACE(TRIM(CAST(descriptor_2 AS VARCHAR)), '\s+', ' ', 'g'), '') AS additional_details_clean,
        CASE
            WHEN UPPER(TRIM(COALESCE(CAST(borough AS VARCHAR), ''))) IN (
                'BRONX', 'BROOKLYN', 'MANHATTAN', 'QUEENS', 'STATEN ISLAND'
            ) THEN UPPER(TRIM(CAST(borough AS VARCHAR)))
            ELSE 'UNSPECIFIED'
        END AS borough,
        NULLIF(TRIM(CAST(incident_zip AS VARCHAR)), '') AS incident_zip,
        TRY_CAST(latitude AS DOUBLE) AS latitude,
        TRY_CAST(longitude AS DOUBLE) AS longitude,
        NULLIF(TRIM(CAST(location AS VARCHAR)), '') AS location_raw,
        NULLIF(TRIM(CAST(council_district AS VARCHAR)), '') AS council_district,
        NULLIF(TRIM(CAST(police_precinct AS VARCHAR)), '') AS police_precinct,
        filename AS source_snapshot_file,
        REGEXP_EXTRACT(filename, '([0-9]{8}T[0-9]{6}Z)', 1) AS snapshot_run_ts
    FROM read_parquet(
        'data/raw/service_requests/year=*/month=*/snapshot_*.parquet',
        filename = true,
        union_by_name = true
    )
    WHERE unique_key IS NOT NULL
      AND TRIM(CAST(unique_key AS VARCHAR)) <> ''
),
ranked AS (
    SELECT
        request_id,
        created_timestamp,
        closed_timestamp,
        request_status,
        agency_code,
        agency_name,
        problem_clean,
        problem_detail_clean,
        additional_details_clean,
        borough,
        incident_zip,
        latitude,
        longitude,
        location_raw,
        council_district,
        police_precinct,
        source_snapshot_file,
        snapshot_run_ts,
        ROW_NUMBER() OVER (
            PARTITION BY request_id
            ORDER BY snapshot_run_ts DESC, source_snapshot_file DESC
        ) AS rn
    FROM raw_union
),
deduped AS (
    SELECT
        request_id,
        created_timestamp,
        closed_timestamp,
        request_status,
        agency_code,
        agency_name,
        COALESCE(problem_clean, 'Unspecified') AS problem_clean,
        problem_detail_clean,
        additional_details_clean,
        borough,
        incident_zip,
        latitude,
        longitude,
        location_raw,
        council_district,
        police_precinct,
        source_snapshot_file,
        snapshot_run_ts
    FROM ranked
    WHERE rn = 1
),
-- Canonicalize case variants deterministically: prefer mixed-case label over ALL-CAPS when both exist
canonical_problem AS (
    SELECT
        UPPER(problem_clean) AS norm_key,
        FIRST(
            problem_clean
            ORDER BY
                CASE WHEN problem_clean <> UPPER(problem_clean) THEN 0 ELSE 1 END ASC,
                cnt DESC,
                problem_clean ASC
        ) AS canonical_val
    FROM (
        SELECT problem_clean, COUNT(*) AS cnt
        FROM deduped
        GROUP BY 1
    ) sub
    GROUP BY 1
),
canonical_problem_detail AS (
    SELECT
        UPPER(problem_detail_clean) AS norm_key,
        FIRST(
            problem_detail_clean
            ORDER BY
                CASE WHEN problem_detail_clean <> UPPER(problem_detail_clean) THEN 0 ELSE 1 END ASC,
                cnt DESC,
                problem_detail_clean ASC
        ) AS canonical_val
    FROM (
        SELECT problem_detail_clean, COUNT(*) AS cnt
        FROM deduped
        WHERE problem_detail_clean IS NOT NULL
        GROUP BY 1
    ) sub
    GROUP BY 1
),
canonical_additional_details AS (
    SELECT
        UPPER(additional_details_clean) AS norm_key,
        FIRST(
            additional_details_clean
            ORDER BY
                CASE WHEN additional_details_clean <> UPPER(additional_details_clean) THEN 0 ELSE 1 END ASC,
                cnt DESC,
                additional_details_clean ASC
        ) AS canonical_val
    FROM (
        SELECT additional_details_clean, COUNT(*) AS cnt
        FROM deduped
        WHERE additional_details_clean IS NOT NULL
        GROUP BY 1
    ) sub
    GROUP BY 1
)
SELECT
    d.request_id,
    d.created_timestamp,
    d.closed_timestamp,
    COALESCE(d.request_status, 'Unknown') AS request_status,
    COALESCE(d.agency_code, 'UNKNOWN') AS agency_code,
    COALESCE(d.agency_name, 'Unknown Agency') AS agency_name,
    cp.canonical_val AS problem,
    cpd.canonical_val AS problem_detail,
    cad.canonical_val AS additional_details,
    d.borough,
    d.incident_zip,
    d.latitude,
    d.longitude,
    d.location_raw,
    d.council_district,
    d.police_precinct,
    UPPER(TRIM(COALESCE(d.agency_name, ''))) AS agency_name_norm,
    UPPER(TRIM(COALESCE(cp.canonical_val, ''))) AS problem_norm,
    UPPER(TRIM(COALESCE(cpd.canonical_val, ''))) AS problem_detail_norm,
    UPPER(TRIM(COALESCE(cad.canonical_val, ''))) AS additional_details_norm,
    CASE
        WHEN d.closed_timestamp IS NOT NULL AND d.created_timestamp IS NOT NULL
             AND d.closed_timestamp >= d.created_timestamp
        THEN DATEDIFF('second', d.created_timestamp, d.closed_timestamp) / 3600.0
        ELSE NULL
    END AS resolution_hours,
    (d.closed_timestamp IS NOT NULL) AS is_closed,
    (d.closed_timestamp IS NULL) AS is_open,
    (
        d.created_timestamp IS NOT NULL
        AND d.created_timestamp >= TIMESTAMP '2020-01-01 00:00:00'
        AND (d.closed_timestamp IS NULL OR d.closed_timestamp >= d.created_timestamp)
    ) AS has_valid_timestamps,
    (
        d.closed_timestamp IS NOT NULL
        AND d.created_timestamp IS NOT NULL
        AND d.closed_timestamp < d.created_timestamp
    ) AS has_negative_duration,
    (
        (UPPER(COALESCE(d.request_status, '')) = 'CLOSED' AND d.closed_timestamp IS NULL)
        OR (UPPER(COALESCE(d.request_status, '')) <> 'CLOSED' AND d.closed_timestamp IS NOT NULL)
    ) AS has_status_closed_mismatch,
    (
        d.latitude IS NOT NULL
        AND d.longitude IS NOT NULL
        AND d.latitude BETWEEN 40.4774 AND 40.9176
        AND d.longitude BETWEEN -74.2591 AND -73.7004
    ) AS has_valid_coordinates,
    (
        d.incident_zip IS NOT NULL
        AND REGEXP_MATCHES(d.incident_zip, '^[0-9]{5}$')
    ) AS has_valid_zip,
    d.source_snapshot_file,
    d.snapshot_run_ts
FROM deduped d
LEFT JOIN canonical_problem cp
    ON UPPER(d.problem_clean) = cp.norm_key
LEFT JOIN canonical_problem_detail cpd
    ON UPPER(d.problem_detail_clean) = cpd.norm_key
LEFT JOIN canonical_additional_details cad
    ON UPPER(d.additional_details_clean) = cad.norm_key;
