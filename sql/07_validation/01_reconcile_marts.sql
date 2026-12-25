-- Purpose: Reconcile total request counts across all Phase 05 analytical marts against canonical facts.fact_service_request.
-- Target: validation.mart_reconciliation
-- Expected: row_diff = 0 for every mart check.

CREATE OR REPLACE TABLE validation.mart_reconciliation AS
WITH canonical AS (
    SELECT
        COUNT(*) AS canonical_total,
        SUM(CASE WHEN is_open THEN 1 ELSE 0 END) AS canonical_open
    FROM facts.fact_service_request
)
SELECT
    'mart_demand_daily' AS mart_name,
    (SELECT COALESCE(SUM(new_requests), 0) FROM marts.mart_demand_daily) AS mart_total,
    c.canonical_total AS expected_total,
    ABS((SELECT COALESCE(SUM(new_requests), 0) FROM marts.mart_demand_daily) - c.canonical_total) AS row_diff
FROM canonical c
UNION ALL
SELECT
    'mart_demand_problem_pareto' AS mart_name,
    (SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_demand_problem_pareto) AS mart_total,
    c.canonical_total AS expected_total,
    ABS((SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_demand_problem_pareto) - c.canonical_total) AS row_diff
FROM canonical c
UNION ALL
SELECT
    'mart_agency_performance' AS mart_name,
    (SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_agency_performance) AS mart_total,
    c.canonical_total AS expected_total,
    ABS((SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_agency_performance) - c.canonical_total) AS row_diff
FROM canonical c
UNION ALL
SELECT
    'mart_backlog_current_aging' AS mart_name,
    (SELECT COALESCE(SUM(open_request_count), 0) FROM marts.mart_backlog_current_aging) AS mart_total,
    c.canonical_open AS expected_total,
    ABS((SELECT COALESCE(SUM(open_request_count), 0) FROM marts.mart_backlog_current_aging) - c.canonical_open) AS row_diff
FROM canonical c
UNION ALL
SELECT
    'mart_sla_performance' AS mart_name,
    (SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_sla_performance) AS mart_total,
    c.canonical_total AS expected_total,
    ABS((SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_sla_performance) - c.canonical_total) AS row_diff
FROM canonical c
UNION ALL
SELECT
    'mart_geographic_summary' AS mart_name,
    (SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_geographic_summary) AS mart_total,
    c.canonical_total AS expected_total,
    ABS((SELECT COALESCE(SUM(total_requests), 0) FROM marts.mart_geographic_summary) - c.canonical_total) AS row_diff
FROM canonical c;
