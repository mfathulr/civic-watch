-- Purpose: Build official SLA reference dimension from deduplicated staging SLA rules.
-- Source: staging.stg_sla_rules
-- Target: dimensions.dim_sla
-- Grain: One row per unique official SLA rule (sla_key), plus one explicit UNMAPPED sentinel row.

CREATE OR REPLACE TABLE dimensions.dim_sla AS
SELECT
    sla_rule_key AS sla_key,
    agency_name,
    problem,
    COALESCE(problem_detail, 'Unspecified') AS problem_detail,
    COALESCE(additional_details, 'Unspecified') AS additional_details,
    sla_text_raw,
    sla_rule_type,
    official_sla_days,
    official_sla_hours,
    snapshot_run_ts AS source_snapshot_ts
FROM staging.stg_sla_rules
UNION ALL
SELECT
    'UNMAPPED' AS sla_key,
    'Unmapped' AS agency_name,
    'Unmapped' AS problem,
    'Unmapped' AS problem_detail,
    'Unmapped' AS additional_details,
    'UNMAPPED' AS sla_text_raw,
    'UNMAPPED' AS sla_rule_type,
    CAST(NULL AS DOUBLE) AS official_sla_days,
    CAST(NULL AS DOUBLE) AS official_sla_hours,
    CAST(NULL AS VARCHAR) AS source_snapshot_ts;
