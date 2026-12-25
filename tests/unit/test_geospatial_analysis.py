"""Unit tests for Phase 07 geospatial hotspot classification, recurrence, and Folium mapping."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from da03.geospatial.spatial_analysis import (
    build_hotspot_folium_map,
    identify_zip_hotspots,
    summarize_recurrence_hotspots,
)


def test_identify_zip_hotspots_classifies_quadrants_and_filters_small_zips() -> None:
    df = pd.DataFrame(
        [
            {"borough": "BRONX", "incident_zip": "10458", "total_requests": 1000, "median_resolution_hours": 40.0, "centroid_lat": 40.86, "centroid_lon": -73.89, "dominant_problem": "Heat/Hot Water"},
            {"borough": "BROOKLYN", "incident_zip": "11201", "total_requests": 900, "median_resolution_hours": 4.0, "centroid_lat": 40.69, "centroid_lon": -73.99, "dominant_problem": "Illegal Parking"},
            {"borough": "QUEENS", "incident_zip": "11101", "total_requests": 200, "median_resolution_hours": 5.0, "centroid_lat": 40.74, "centroid_lon": -73.94, "dominant_problem": "Illegal Parking"},
            {"borough": "MANHATTAN", "incident_zip": "10002", "total_requests": 150, "median_resolution_hours": 6.0, "centroid_lat": 40.71, "centroid_lon": -73.98, "dominant_problem": "Traffic"},
            {"borough": "STATEN ISLAND", "incident_zip": "10301", "total_requests": 10, "median_resolution_hours": 100.0, "centroid_lat": 40.63, "centroid_lon": -74.09, "dominant_problem": "Noise"},
            {"borough": "UNSPECIFIED", "incident_zip": "UNSPECIFIED", "total_requests": 500, "median_resolution_hours": 50.0, "centroid_lat": None, "centroid_lon": None, "dominant_problem": "Other"},
        ]
    )

    hotspots = identify_zip_hotspots(df, min_requests=50)
    # Small ZIP (10301, n=10) and UNSPECIFIED must be excluded
    assert len(hotspots) == 4
    assert "10301" not in set(hotspots["incident_zip"])
    assert "UNSPECIFIED" not in set(hotspots["incident_zip"])
    assert (
        hotspots.loc[hotspots["incident_zip"] == "10458", "hotspot_quadrant"].iloc[0]
        == "Critical: High Demand + Slow Resolution"
    )


def test_summarize_recurrence_and_build_folium_map(tmp_path: Path) -> None:
    rec_df = pd.DataFrame(
        [
            {"borough": "BRONX", "incident_zip": "10458", "problem": "Heat/Hot Water", "total_requests": 359, "requests_per_active_day": 39.89},
            {"borough": "MANHATTAN", "incident_zip": "10002", "problem": "Traffic", "total_requests": 487, "requests_per_active_day": 54.11},
        ]
    )
    top = summarize_recurrence_hotspots(rec_df, top_n=1)
    assert len(top) == 1
    assert top.loc[0, "incident_zip"] == "10002"

    map_df = pd.DataFrame(
        [
            {
                "borough": "BRONX",
                "incident_zip": "10458",
                "total_requests": 359,
                "median_resolution_hours": 24.0,
                "centroid_lat": 40.86,
                "centroid_lon": -73.89,
                "dominant_problem": "Heat/Hot Water",
                "hotspot_quadrant": "Critical: High Demand + Slow Resolution",
            }
        ]
    )
    out_html = tmp_path / "nyc_map.html"
    build_hotspot_folium_map(map_df, output_html=out_html)
    assert out_html.exists()
    assert "10458" in out_html.read_text(encoding="utf-8")
