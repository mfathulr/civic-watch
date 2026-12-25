"""Geospatial hotspot detection, recurrence summarization, and interactive Folium mapping."""

from __future__ import annotations

from pathlib import Path

import folium
import numpy as np
import pandas as pd


def identify_zip_hotspots(
    geo_summary_df: pd.DataFrame,
    min_requests: int = 50,
) -> pd.DataFrame:
    """Classify ZIP codes into operational hotspot quadrants using demand and resolution z-scores.

    Filters out UNSPECIFIED ZIPs and ZIPs with insufficient sample size (< min_requests)
    so spatial hotspot classifications remain statistically stable.
    """
    df = geo_summary_df.loc[
        (geo_summary_df["incident_zip"] != "UNSPECIFIED")
        & (geo_summary_df["total_requests"] >= min_requests)
        & geo_summary_df["median_resolution_hours"].notna()
    ].copy()
    if df.empty:
        return pd.DataFrame()

    vol_mean = float(df["total_requests"].mean())
    vol_std = float(df["total_requests"].std(ddof=0))
    res_mean = float(df["median_resolution_hours"].mean())
    res_std = float(df["median_resolution_hours"].std(ddof=0))

    df["demand_zscore"] = (
        (df["total_requests"] - vol_mean) / vol_std if vol_std > 0 else 0.0
    )
    df["resolution_zscore"] = (
        (df["median_resolution_hours"] - res_mean) / res_std if res_std > 0 else 0.0
    )

    conditions = [
        (df["demand_zscore"] >= 0.5) & (df["resolution_zscore"] >= 0.5),
        (df["demand_zscore"] >= 0.5) & (df["resolution_zscore"] < 0.5),
        (df["demand_zscore"] < 0.5) & (df["resolution_zscore"] >= 0.5),
    ]
    labels = [
        "Critical: High Demand + Slow Resolution",
        "High Demand + Normal/Fast Resolution",
        "Lower Demand + Slow Resolution",
    ]
    df["hotspot_quadrant"] = np.select(conditions, labels, default="Baseline")
    df["demand_zscore"] = df["demand_zscore"].round(2)
    df["resolution_zscore"] = df["resolution_zscore"].round(2)

    return df.sort_values(
        ["demand_zscore", "resolution_zscore"], ascending=[False, False]
    ).reset_index(drop=True)


def summarize_recurrence_hotspots(
    recurrence_df: pd.DataFrame,
    top_n: int = 20,
) -> pd.DataFrame:
    """Return top recurring (borough, incident_zip, problem) clusters ordered by volume and frequency."""
    if recurrence_df.empty:
        return pd.DataFrame()
    return (
        recurrence_df.sort_values(
            ["total_requests", "requests_per_active_day"],
            ascending=[False, False],
        )
        .head(top_n)
        .reset_index(drop=True)
    )


def build_hotspot_folium_map(
    hotspot_df: pd.DataFrame,
    output_html: Path | None = None,
) -> folium.Map:
    """Build an interactive Folium circle-marker map of NYC ZIP code service hotspots."""
    nyc_map = folium.Map(location=[40.7128, -74.0060], zoom_start=11, tiles="CartoDB positron")

    color_map = {
        "Critical: High Demand + Slow Resolution": "#dc2626",
        "High Demand + Normal/Fast Resolution": "#ea580c",
        "Lower Demand + Slow Resolution": "#7c3aed",
        "Baseline": "#2563eb",
    }

    valid_geo = hotspot_df.dropna(subset=["centroid_lat", "centroid_lon"])
    max_req = float(valid_geo["total_requests"].max()) if not valid_geo.empty else 1.0

    for _, row in valid_geo.iterrows():
        quad = str(row.get("hotspot_quadrant", "Baseline"))
        color = color_map.get(quad, "#2563eb")
        radius = 4.0 + 14.0 * (float(row["total_requests"]) / max(max_req, 1.0))
        popup_html = (
            f"<b>ZIP {row['incident_zip']} ({row['borough']})</b><br>"
            f"Quadrant: {quad}<br>"
            f"Total Requests: {int(row['total_requests']):,}<br>"
            f"Median Resolution: {row['median_resolution_hours']}h<br>"
            f"Dominant Problem: {row.get('dominant_problem', 'N/A')}"
        )
        folium.CircleMarker(
            location=[float(row["centroid_lat"]), float(row["centroid_lon"])],
            radius=radius,
            color=color,
            fill=True,
            fill_color=color,
            fill_opacity=0.65,
            popup=folium.Popup(popup_html, max_width=280),
        ).add_to(nyc_map)

    if output_html is not None:
        output_html.parent.mkdir(parents=True, exist_ok=True)
        nyc_map.save(str(output_html))

    return nyc_map
