-- Purpose: Build conformed agency dimension from standardized service requests.
-- Source: staging.stg_service_requests_enriched
-- Target: dimensions.dim_agency
-- Grain: One row per unique (agency_code, agency_name) combination.

CREATE OR REPLACE TABLE dimensions.dim_agency AS
WITH distinct_agencies AS (
    SELECT
        agency_code,
        agency_name,
        MIN(CAST(created_timestamp AS DATE)) AS effective_start_date
    FROM staging.stg_service_requests_enriched
    GROUP BY 1, 2
)
SELECT
    MD5(CONCAT_WS('|', agency_code, agency_name)) AS agency_key,
    agency_code,
    agency_name,
    CASE
        WHEN agency_code IN ('NYPD', 'FDNY', 'OOS') THEN 'Public Safety'
        WHEN agency_code IN ('HPD', 'DOB', 'DHS') THEN 'Housing & Buildings'
        WHEN agency_code IN ('DSNY', 'DEP', 'DPR') THEN 'Environment & Sanitation'
        WHEN agency_code IN ('DOT', 'TLC') THEN 'Transportation & Mobility'
        WHEN agency_code IN ('DOHMH', 'DCWP') THEN 'Health & Consumer Protection'
        ELSE 'Other City Services'
    END AS agency_group,
    effective_start_date,
    CAST(NULL AS DATE) AS effective_end_date
FROM distinct_agencies
ORDER BY agency_code, agency_name;
