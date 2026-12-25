-- Purpose: Deduplicate raw NYC 311 Parquet snapshots across overlapping runs, standardize columns, and flag data quality anomalies.
-- Source: data/raw/service_requests/year=*/month=*/snapshot_*.parquet
-- Target: staging.stg_service_requests
-- Grain: One row per unique service request (request_id) from the latest ingested snapshot.

CREATE OR REPLACE TABLE staging.stg_service_requests AS
WITH raw_union AS (
    SELECT
        TRIM(CAST(unique_key AS VARCHAR)) AS request_id,
        TRY_CAST(created_date AS TIMESTAMP) AS created_timestamp,
        TRY_CAST(closed_date AS TIMESTAMP) AS closed_timestamp,
        NULLIF(TRIM(CAST(status AS VARCHAR)), '') AS request_status,
        UPPER(NULLIF(TRIM(CAST(agency AS VARCHAR)), '')) AS agency_code,
        NULLIF(TRIM(CAST(agency_name AS VARCHAR)), '') AS agency_name,
        NULLIF(TRIM(CAST(complaint_type AS VARCHAR)), '') AS problem,
        NULLIF(TRIM(CAST(descriptor AS VARCHAR)), '') AS problem_detail,
        NULLIF(TRIM(CAST(descriptor_2 AS VARCHAR)), '') AS additional_details,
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
        problem,
        problem_detail,
        additional_details,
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
)
SELECT
    request_id,
    created_timestamp,
    closed_timestamp,
    COALESCE(request_status, 'Unknown') AS request_status,
    COALESCE(agency_code, 'UNKNOWN') AS agency_code,
    COALESCE(agency_name, 'Unknown Agency') AS agency_name,
    COALESCE(problem, 'Unspecified') AS problem,
    problem_detail,
    additional_details,
    borough,
    incident_zip,
    latitude,
    longitude,
    location_raw,
    council_district,
    police_precinct,
    UPPER(TRIM(COALESCE(agency_name, ''))) AS agency_name_norm,
    UPPER(TRIM(COALESCE(problem, ''))) AS problem_norm,
    UPPER(TRIM(COALESCE(problem_detail, ''))) AS problem_detail_norm,
    UPPER(TRIM(COALESCE(additional_details, ''))) AS additional_details_norm,
    CASE
        WHEN closed_timestamp IS NOT NULL AND created_timestamp IS NOT NULL
             AND closed_timestamp >= created_timestamp
        THEN DATEDIFF('second', created_timestamp, closed_timestamp) / 3600.0
        ELSE NULL
    END AS resolution_hours,
    (closed_timestamp IS NOT NULL) AS is_closed,
    (closed_timestamp IS NULL) AS is_open,
    (
        created_timestamp IS NOT NULL
        AND created_timestamp >= TIMESTAMP '2020-01-01 00:00:00'
        AND (closed_timestamp IS NULL OR closed_timestamp >= created_timestamp)
    ) AS has_valid_timestamps,
    (
        closed_timestamp IS NOT NULL
        AND created_timestamp IS NOT NULL
        AND closed_timestamp < created_timestamp
    ) AS has_negative_duration,
    (
        (UPPER(COALESCE(request_status, '')) = 'CLOSED' AND closed_timestamp IS NULL)
        OR (UPPER(COALESCE(request_status, '')) <> 'CLOSED' AND closed_timestamp IS NOT NULL)
    ) AS has_status_closed_mismatch,
    (
        latitude IS NOT NULL
        AND longitude IS NOT NULL
        AND latitude BETWEEN 40.4774 AND 40.9176
        AND longitude BETWEEN -74.2591 AND -73.7004
    ) AS has_valid_coordinates,
    (
        incident_zip IS NOT NULL
        AND REGEXP_MATCHES(incident_zip, '^[0-9]{5}$')
    ) AS has_valid_zip,
    source_snapshot_file,
    snapshot_run_ts
FROM ranked
WHERE rn = 1;
