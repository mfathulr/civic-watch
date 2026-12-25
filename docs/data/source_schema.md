# Source Schema & API Field Mapping - Civic Watch

Verified against Socrata Metadata API (`/api/views/{dataset_id}.json`) on **2026-12-25**.

## 1. NYC 311 Service Requests (`erm2-nwe9`)

| API `fieldName` | NYC Open Data UI Label | Socrata Type | Business Target Name | Notes |
| --- | --- | --- | --- | --- |
| `unique_key` | Unique Key | `text` | `request_id` | Primary identifier |
| `created_date` | Created Date | `calendar_date` | `created_timestamp` | Creation timestamp |
| `closed_date` | Closed Date | `calendar_date` | `closed_timestamp` | Nullable; open requests are right-censored |
| `status` | Status | `text` | `request_status` | Current status (`Closed`, `In Progress`, `Open`, `Assigned`) |
| `agency` | Agency | `text` | `agency_code` | Acronym (e.g., `NYPD`, `HPD`) |
| `agency_name` | Agency Name | `text` | `agency_name` | Full name; join key to `cs9t-e3x8.agency` |
| `complaint_type` | Problem (formerly Complaint Type) | `text` | `problem` | Level 1 problem hierarchy |
| `descriptor` | Problem Detail (formerly Descriptor) | `text` | `problem_detail` | Level 2 problem hierarchy |
| `descriptor_2` | Additional Details | `text` | `additional_details` | Level 3 problem hierarchy (optional, ~59% null) |
| `borough` | Borough | `text` | `borough` | NYC borough or `Unspecified` |
| `incident_zip` | Incident Zip | `text` | `incident_zip` | 5-digit ZIP code |
| `latitude` | Latitude | `number` | `latitude` | WGS84 latitude |
| `longitude` | Longitude | `number` | `longitude` | WGS84 longitude |
| `location` | Location | `point` | `location_raw` | Serialized GeoJSON point in Parquet |
| `council_district` | Council District | `text` | `council_district` | City Council district |
| `police_precinct` | Police Precinct | `text` | `police_precinct` | NYPD precinct |

## 2. Official 311 Service Level Agreements (`cs9t-e3x8`)

| API `fieldName` | NYC Open Data UI Label | Socrata Type | Business Target Name | Notes |
| --- | --- | --- | --- | --- |
| `agency` | Agency | `text` | `agency_name` | Full agency name (21 distinct agencies) |
| `problem` | Problem | `text` | `problem` | Level 1 problem category |
| `problem_details` | Problem_Details | `text` | `problem_detail` | Level 2 problem detail |
| `additional_details` | Additional Details | `text` | `additional_details` | Level 3 detail (optional) |
| `sla_days` | SLA | `text` | `official_sla_days` | Raw text (`4 days`, `8 hours`, `SLA Not Managed by 311`); parsed in Phase 03 |
