# Data Dictionary - Civic Watch (Canonical Business Fields)

Initial business field definitions established during Phase 01 Source Discovery. This dictionary expands in Phase 03 and Phase 04 as staging, dimension, and fact tables are implemented.

| Business Column | Logical Type | Nullable | Description | Quality / Business Rule |
| --- | --- | --- | --- | --- |
| `request_id` | VARCHAR | No | Deterministic unique identifier for a 311 service request (`unique_key`). | Must be unique per snapshot. |
| `created_timestamp` | TIMESTAMP | No | Timestamp when the service request was submitted. | Must be `>= 2020-01-01` and not in the future. |
| `closed_timestamp` | TIMESTAMP | Yes | Timestamp when the responding agency closed the request. | If non-null, must satisfy `closed_timestamp >= created_timestamp`. |
| `request_status` | VARCHAR | No | Current lifecycle status reported by NYC 311. | Do not use alone to reconstruct historical backlog. |
| `agency_code` | VARCHAR | No | Acronym of the responding NYC agency. | Standardized uppercase trimmed string. |
| `agency_name` | VARCHAR | No | Full official name of the responding NYC agency. | Primary agency join key for Official SLA matching. |
| `problem` | VARCHAR | No | Top-level service request problem category (`complaint_type`). | Standardized in `dim_problem`. |
| `problem_detail` | VARCHAR | Yes | Second-level problem detail (`descriptor`). | Dependent on `problem`. |
| `additional_details` | VARCHAR | Yes | Third-level problem context (`descriptor_2`). | Optional across many problem types. |
| `borough` | VARCHAR | Yes | NYC borough (`BRONX`, `BROOKLYN`, `MANHATTAN`, `QUEENS`, `STATEN ISLAND`, `UNSPECIFIED`). | Normalized uppercase. |
| `incident_zip` | VARCHAR | Yes | Incident ZIP code. | Validated for 5-digit format in Phase 03. |
| `latitude` | DOUBLE | Yes | Incident WGS84 latitude. | Valid NYC range: `[40.4774, 40.9176]`. |
| `longitude` | DOUBLE | Yes | Incident WGS84 longitude. | Valid NYC range: `[-74.2591, -73.7004]`. |
| `official_sla_days` | DOUBLE | Yes | Official SLA commitment converted to days from `cs9t-e3x8.sla_days`. | Null if `UNMAPPED` or `SLA Not Managed by 311`. |
