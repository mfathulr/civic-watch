-- Purpose: Reconstruct historical daily agency backlog and aging buckets using lifecycle timestamps (DEC-003).
-- Rule: At end-of-day snapshot t, a request is open iff created_timestamp <= t AND (closed_timestamp IS NULL OR closed_timestamp > t).
-- Sources: facts.fact_service_request, dimensions.dim_date
-- Target: facts.fact_daily_agency_backlog
-- Grain: One row per agency_key per snapshot_date_key within the observed created_date window.

CREATE OR REPLACE TABLE facts.fact_daily_agency_backlog AS
WITH observed_dates AS (
    SELECT
        d.date_key AS snapshot_date_key,
        d.date AS snapshot_date,
        CAST(d.date AS TIMESTAMP) + INTERVAL 23 HOUR + INTERVAL 59 MINUTE + INTERVAL 59 SECOND AS snapshot_eod_ts
    FROM dimensions.dim_date d
    WHERE d.date >= (SELECT MIN(CAST(created_timestamp AS DATE)) FROM facts.fact_service_request)
      AND d.date <= (SELECT MAX(CAST(created_timestamp AS DATE)) FROM facts.fact_service_request)
),
open_at_snapshot AS (
    SELECT
        od.snapshot_date_key,
        od.snapshot_date,
        f.agency_key,
        DATEDIFF('second', f.created_timestamp, od.snapshot_eod_ts) / 86400.0 AS age_days,
        CASE
            WHEN f.official_sla_hours IS NOT NULL
                 AND (DATEDIFF('second', f.created_timestamp, od.snapshot_eod_ts) / 3600.0) > f.official_sla_hours
            THEN 1 ELSE 0
        END AS is_overdue_at_snapshot
    FROM observed_dates od
    INNER JOIN facts.fact_service_request f
        ON f.created_timestamp <= od.snapshot_eod_ts
       AND (f.closed_timestamp IS NULL OR f.closed_timestamp > od.snapshot_eod_ts)
),
daily_inflow AS (
    SELECT
        created_date_key AS snapshot_date_key,
        agency_key,
        COUNT(*) AS new_requests_on_date
    FROM facts.fact_service_request
    GROUP BY 1, 2
),
daily_outflow AS (
    SELECT
        closed_date_key AS snapshot_date_key,
        agency_key,
        COUNT(*) AS closed_requests_on_date
    FROM facts.fact_service_request
    WHERE closed_date_key IS NOT NULL
    GROUP BY 1, 2
),
backlog_agg AS (
    SELECT
        snapshot_date_key,
        agency_key,
        COUNT(*) AS open_backlog_count,
        SUM(CASE WHEN age_days <= 1.0 THEN 1 ELSE 0 END) AS backlog_age_0_1d,
        SUM(CASE WHEN age_days > 1.0 AND age_days <= 7.0 THEN 1 ELSE 0 END) AS backlog_age_2_7d,
        SUM(CASE WHEN age_days > 7.0 AND age_days <= 30.0 THEN 1 ELSE 0 END) AS backlog_age_8_30d,
        SUM(CASE WHEN age_days > 30.0 AND age_days <= 60.0 THEN 1 ELSE 0 END) AS backlog_age_31_60d,
        SUM(CASE WHEN age_days > 60.0 AND age_days <= 90.0 THEN 1 ELSE 0 END) AS backlog_age_61_90d,
        SUM(CASE WHEN age_days > 90.0 THEN 1 ELSE 0 END) AS backlog_age_gt_90d,
        SUM(is_overdue_at_snapshot) AS overdue_open_count
    FROM open_at_snapshot
    GROUP BY 1, 2
),
all_keys AS (
    SELECT snapshot_date_key, agency_key FROM backlog_agg
    UNION
    SELECT snapshot_date_key, agency_key FROM daily_inflow
    UNION
    SELECT snapshot_date_key, agency_key FROM daily_outflow
    WHERE snapshot_date_key IN (SELECT snapshot_date_key FROM observed_dates)
)
SELECT
    k.snapshot_date_key,
    od.snapshot_date,
    k.agency_key,
    COALESCE(b.open_backlog_count, 0) AS open_backlog_count,
    COALESCE(i.new_requests_on_date, 0) AS new_requests_on_date,
    COALESCE(o.closed_requests_on_date, 0) AS closed_requests_on_date,
    COALESCE(i.new_requests_on_date, 0) - COALESCE(o.closed_requests_on_date, 0) AS net_backlog_change,
    COALESCE(b.backlog_age_0_1d, 0) AS backlog_age_0_1d,
    COALESCE(b.backlog_age_2_7d, 0) AS backlog_age_2_7d,
    COALESCE(b.backlog_age_8_30d, 0) AS backlog_age_8_30d,
    COALESCE(b.backlog_age_31_60d, 0) AS backlog_age_31_60d,
    COALESCE(b.backlog_age_61_90d, 0) AS backlog_age_61_90d,
    COALESCE(b.backlog_age_gt_90d, 0) AS backlog_age_gt_90d,
    COALESCE(b.overdue_open_count, 0) AS overdue_open_count
FROM all_keys k
INNER JOIN observed_dates od
    ON k.snapshot_date_key = od.snapshot_date_key
LEFT JOIN backlog_agg b
    ON k.snapshot_date_key = b.snapshot_date_key
   AND k.agency_key = b.agency_key
LEFT JOIN daily_inflow i
    ON k.snapshot_date_key = i.snapshot_date_key
   AND k.agency_key = i.agency_key
LEFT JOIN daily_outflow o
    ON k.snapshot_date_key = o.snapshot_date_key
   AND k.agency_key = o.agency_key
ORDER BY 1, 3;
