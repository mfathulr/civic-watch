import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ZipHotspotItem } from "../types";

const QUAD_COLORS: Record<string, string> = {
  "Critical: High Demand + Slow Resolution": "#B91C1C",
  "High Demand + Normal/Fast Resolution": "#B45309",
  "Lower Demand + Slow Resolution": "#64748B",
  Baseline: "#1D4ED8",
};

interface NycHotspotMapProps {
  hotspots: ZipHotspotItem[];
}

export function NycHotspotMap({ hotspots }: NycHotspotMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [40.7128, -73.98],
      zoom: 11,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const valid = hotspots.filter(
      (z) => z.centroid_lat !== null && z.centroid_lon !== null
    );
    if (valid.length === 0) return;

    const maxReq = Math.max(...valid.map((z) => z.total_requests), 1);
    const bounds: [number, number][] = [];

    for (const z of valid) {
      const lat = z.centroid_lat as number;
      const lon = z.centroid_lon as number;
      bounds.push([lat, lon]);

      const color = QUAD_COLORS[z.hotspot_quadrant] ?? "#1D4ED8";
      const radius = 5 + 13 * (z.total_requests / maxReq);
      const slaText =
        z.closed_sla_compliance_pct !== null
          ? `${z.closed_sla_compliance_pct.toFixed(1)}%`
          : "N/A";

      const marker = L.circleMarker([lat, lon], {
        radius,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.65,
      });

      marker.bindPopup(
        `<div style="font-family: 'IBM Plex Sans', sans-serif; font-size: 12px; line-height: 1.5; color: #0F172A;">
          <div style="font-weight: 600;">ZIP ${z.incident_zip} (${z.borough})</div>
          <div style="color: ${color}; font-weight: 500; margin-bottom: 4px;">${z.hotspot_quadrant}</div>
          <div>Requests: <b>${z.total_requests.toLocaleString()}</b></div>
          <div>Median resolution: <b>${z.median_resolution_hours.toFixed(1)}h</b></div>
          <div>Closed SLA: <b>${slaText}</b></div>
          <div>Primary issue: <b>${z.dominant_problem}</b></div>
        </div>`
      );
      marker.addTo(group);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [hotspots]);

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="h-80 w-full rounded-lg border border-[var(--cw-border)] z-0"
        aria-label="Interactive NYC 311 ZIP code service map"
      />
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--cw-ink-secondary)]">
        {Object.entries(QUAD_COLORS).map(([label, color]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: color }}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
