-- Purpose: Build geographic dimension with explicit location quality classification.
-- Source: staging.stg_service_requests_enriched
-- Target: dimensions.dim_geography
-- Grain: One row per unique (borough, incident_zip, council_district, police_precinct, latitude_rounded, longitude_rounded).

CREATE OR REPLACE TABLE dimensions.dim_geography AS
WITH distinct_geo AS (
    SELECT
        borough,
        COALESCE(incident_zip, 'UNSPECIFIED') AS incident_zip,
        COALESCE(council_district, 'UNSPECIFIED') AS council_district,
        COALESCE(police_precinct, 'UNSPECIFIED') AS police_precinct,
        ROUND(latitude, 5) AS latitude,
        ROUND(longitude, 5) AS longitude,
        BOOL_OR(has_valid_coordinates) AS has_valid_coordinates,
        BOOL_OR(has_valid_zip) AS has_valid_zip
    FROM staging.stg_service_requests_enriched
    GROUP BY 1, 2, 3, 4, 5, 6
)
SELECT
    MD5(
        CONCAT_WS(
            '|',
            borough,
            incident_zip,
            council_district,
            police_precinct,
            COALESCE(CAST(latitude AS VARCHAR), 'NULL'),
            COALESCE(CAST(longitude AS VARCHAR), 'NULL')
        )
    ) AS geography_key,
    borough,
    incident_zip,
    council_district,
    police_precinct,
    latitude,
    longitude,
    CASE
        WHEN has_valid_coordinates AND has_valid_zip THEN 'VALID_COORDS_AND_ZIP'
        WHEN has_valid_coordinates THEN 'VALID_COORDS_ONLY'
        WHEN has_valid_zip THEN 'ZIP_ONLY'
        WHEN borough <> 'UNSPECIFIED' THEN 'BOROUGH_ONLY'
        ELSE 'MISSING_LOCATION'
    END AS geography_quality_status
FROM distinct_geo;
