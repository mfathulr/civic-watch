# Entity Relationship Diagram (ERD) - Civic Watch Star Schema

```mermaid
erDiagram
    DIM_DATE ||--o{ FACT_SERVICE_REQUEST : "created_date_key"
    DIM_DATE ||--o{ FACT_SERVICE_REQUEST : "closed_date_key"
    DIM_AGENCY ||--o{ FACT_SERVICE_REQUEST : "agency_key"
    DIM_PROBLEM ||--o{ FACT_SERVICE_REQUEST : "problem_key"
    DIM_GEOGRAPHY ||--o{ FACT_SERVICE_REQUEST : "geography_key"
    DIM_SLA ||--o{ FACT_SERVICE_REQUEST : "sla_key"

    DIM_DATE ||--o{ FACT_DAILY_AGENCY_DEMAND : "date_key"
    DIM_AGENCY ||--o{ FACT_DAILY_AGENCY_DEMAND : "agency_key"

    DIM_DATE ||--o{ FACT_DAILY_AGENCY_BACKLOG : "snapshot_date_key"
    DIM_AGENCY ||--o{ FACT_DAILY_AGENCY_BACKLOG : "agency_key"

    DIM_DATE ||--o{ FACT_DAILY_PROBLEM_DEMAND : "date_key"

    FACT_SERVICE_REQUEST {
        varchar request_key PK
        int created_date_key FK
        int closed_date_key FK
        varchar agency_key FK
        varchar problem_key FK
        varchar geography_key FK
        varchar sla_key FK
        timestamp created_timestamp
        timestamp closed_timestamp
        double resolution_hours
        double current_age_hours
        varchar aging_bucket
        boolean is_closed
        boolean is_open
        varchar sla_mapping_status
        boolean sla_met
        boolean is_overdue_open
        double sla_breach_hours
    }

    DIM_DATE {
        int date_key PK
        date date
        int year
        int quarter
        int month
        varchar year_month
        boolean is_weekend
    }

    DIM_AGENCY {
        varchar agency_key PK
        varchar agency_code
        varchar agency_name
        varchar agency_group
    }

    DIM_PROBLEM {
        varchar problem_key PK
        varchar problem
        varchar problem_detail
        varchar additional_details
        varchar problem_group
    }

    DIM_GEOGRAPHY {
        varchar geography_key PK
        varchar borough
        varchar incident_zip
        varchar council_district
        varchar police_precinct
        double latitude
        double longitude
        varchar geography_quality_status
    }

    DIM_SLA {
        varchar sla_key PK
        varchar agency_name
        varchar problem
        varchar sla_rule_type
        double official_sla_days
        double official_sla_hours
    }

    FACT_DAILY_AGENCY_DEMAND {
        int date_key PK
        varchar agency_key PK
        bigint new_requests
        bigint closed_cohort_requests
        bigint mapped_sla_requests
        double median_resolution_hours
        double p90_resolution_hours
    }

    FACT_DAILY_AGENCY_BACKLOG {
        int snapshot_date_key PK
        varchar agency_key PK
        bigint open_backlog_count
        bigint new_requests_on_date
        bigint closed_requests_on_date
        bigint net_backlog_change
        bigint overdue_open_count
    }

    FACT_DAILY_PROBLEM_DEMAND {
        int date_key PK
        varchar problem PK
        bigint new_requests
        double median_resolution_hours
    }
```
