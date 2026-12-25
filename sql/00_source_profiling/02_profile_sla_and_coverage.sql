-- Purpose: Profile Official 311 SLA dataset and estimate preliminary SLA coverage on sampled service requests
-- Inputs:
--   data/raw/sla/sample_sla_profile.parquet
--   data/raw/service_requests/sample_profile.parquet
-- Note: cs9t-e3x8.agency stores full agency names, matching erm2-nwe9.agency_name (not acronym erm2-nwe9.agency).
-- Grain: Summary coverage metrics across sampled service requests

WITH raw_sla AS (
    SELECT
        UPPER(TRIM(COALESCE(agency, ''))) AS agency_name_norm,
        UPPER(TRIM(COALESCE(problem, ''))) AS problem_norm,
        UPPER(TRIM(COALESCE(problem_details, ''))) AS problem_detail_norm,
        UPPER(TRIM(COALESCE(additional_details, ''))) AS additional_details_norm,
        TRIM(COALESCE(sla_days, '')) AS sla_text,
        CASE
            WHEN LOWER(TRIM(COALESCE(sla_days, ''))) LIKE '%not managed%' THEN FALSE
            WHEN REGEXP_MATCHES(LOWER(TRIM(COALESCE(sla_days, ''))), '^[0-9]+(\.[0-9]+)?\s*(day|days|hour|hours|business day|business days)$') THEN TRUE
            ELSE FALSE
        END AS has_parseable_sla
    FROM read_parquet('data/raw/sla/sample_sla_profile.parquet')
),
sla_agency_problem AS (
    SELECT
        agency_name_norm,
        problem_norm,
        BOOL_OR(has_parseable_sla) AS has_parseable_sla
    FROM raw_sla
    GROUP BY 1, 2
),
sla_agency_problem_detail AS (
    SELECT
        agency_name_norm,
        problem_norm,
        problem_detail_norm,
        BOOL_OR(has_parseable_sla) AS has_parseable_sla
    FROM raw_sla
    GROUP BY 1, 2, 3
),
raw_sr AS (
    SELECT
        unique_key,
        UPPER(TRIM(COALESCE(agency_name, ''))) AS agency_name_norm,
        UPPER(TRIM(COALESCE(complaint_type, ''))) AS problem_norm,
        UPPER(TRIM(COALESCE(descriptor, ''))) AS problem_detail_norm
    FROM read_parquet('data/raw/service_requests/sample_profile.parquet')
)
SELECT
    COUNT(*) AS sample_requests,
    SUM(CASE WHEN ap.problem_norm IS NOT NULL THEN 1 ELSE 0 END) AS matched_agency_problem,
    ROUND(
        100.0 * SUM(CASE WHEN ap.problem_norm IS NOT NULL THEN 1 ELSE 0 END) / COUNT(*),
        2
    ) AS pct_matched_agency_problem,
    SUM(CASE WHEN apd.problem_detail_norm IS NOT NULL THEN 1 ELSE 0 END) AS matched_agency_problem_detail,
    ROUND(
        100.0 * SUM(CASE WHEN apd.problem_detail_norm IS NOT NULL THEN 1 ELSE 0 END) / COUNT(*),
        2
    ) AS pct_matched_agency_problem_detail,
    SUM(CASE WHEN apd.has_parseable_sla THEN 1 ELSE 0 END) AS matched_detail_with_numeric_sla,
    ROUND(
        100.0 * SUM(CASE WHEN apd.has_parseable_sla THEN 1 ELSE 0 END) / COUNT(*),
        2
    ) AS pct_matched_detail_with_numeric_sla
FROM raw_sr sr
LEFT JOIN sla_agency_problem ap
    ON sr.agency_name_norm = ap.agency_name_norm
    AND sr.problem_norm = ap.problem_norm
LEFT JOIN sla_agency_problem_detail apd
    ON sr.agency_name_norm = apd.agency_name_norm
    AND sr.problem_norm = apd.problem_norm
    AND sr.problem_detail_norm = apd.problem_detail_norm;
