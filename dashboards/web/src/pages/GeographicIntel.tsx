import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ExceptionWatchlist, type WatchlistFlag } from "../components/ExceptionWatchlist";
import { KpiCard } from "../components/KpiCard";
import { SectionPanel } from "../components/SectionPanel";
import { StoryHeader } from "../components/StoryHeader";
import type { DashboardBundle } from "../types";

const QUAD_COLORS: Record<string, string> = {
  "Critical: High Demand + Slow Resolution": "#B91C1C",
  "High Demand + Normal/Fast Resolution": "#B45309",
  "Lower Demand + Slow Resolution": "#64748B",
  Baseline: "#93C5FD",
};

export function GeographicIntel({ data }: { data: DashboardBundle }) {
  const [selectedBorough, setSelectedBorough] = useState<string>("ALL");

  const validBoroughs = useMemo(
    () => data.borough_performance.filter((b) => b.borough !== "UNSPECIFIED"),
    [data.borough_performance]
  );

  const boroughs = useMemo(
    () => ["ALL", ...validBoroughs.map((b) => b.borough)],
    [validBoroughs]
  );

  const filteredHotspots = useMemo(() => {
    if (selectedBorough === "ALL") return data.zip_hotspots;
    return data.zip_hotspots.filter((z) => z.borough === selectedBorough);
  }, [data.zip_hotspots, selectedBorough]);

  const filteredRecurrence = useMemo(() => {
    if (selectedBorough === "ALL") return data.recurrence_top;
    return data.recurrence_top.filter((r) => r.borough === selectedBorough);
  }, [data.recurrence_top, selectedBorough]);

  const bronx = validBoroughs.find((b) => b.borough === "BRONX");
  const brooklyn = validBoroughs.find((b) => b.borough === "BROOKLYN");
  const criticalZipCount = data.zip_hotspots.filter(
    (z) => z.hotspot_quadrant === "Critical: High Demand + Slow Resolution"
  ).length;
  const cityMedian = data.executive_kpis.median_resolution_hours;

  const geoWatchFlags: WatchlistFlag[] = useMemo(
    () =>
      filteredHotspots
        .filter((z) => z.hotspot_quadrant === "Critical: High Demand + Slow Resolution")
        .slice(0, 6)
        .map((z) => ({
          entity: `ZIP ${z.incident_zip} (${z.borough})`,
          severity: "Critical",
          metricLabel: `Dominant: ${z.dominant_problem}`,
          observed: `${z.total_requests.toLocaleString()} req | ${z.median_resolution_hours.toFixed(1)}h median`,
          threshold: "Demand z < 0.5 or Resolution z < 0.5",
        })),
    [filteredHotspots]
  );

  return (
    <div className="space-y-8">
      <StoryHeader
        chapter="Geographic and recurrence intelligence"
        headline={`Bronx median resolution (${bronx?.median_resolution_hours?.toFixed(1) ?? "22.6"}h) is 4.5x slower than Brooklyn (${brooklyn?.median_resolution_hours?.toFixed(1) ?? "5.0"}h)`}
        context="Raw request volume is not population-normalized. Recurring requests within one ZIP code do not establish identical physical incidents."
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
            Borough
            <select
              value={selectedBorough}
              onChange={(e) => setSelectedBorough(e.target.value)}
              className="border border-[#CBD5E1] rounded-lg px-3 py-1.5 text-xs bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              {boroughs.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        }
      />

      {/* Layer 1: Anchored KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Highest demand borough"
          value="Brooklyn"
          anchor={`${brooklyn?.total_requests.toLocaleString()} requests (${brooklyn?.demand_share_pct.toFixed(1)}% share)`}
          status="neutral"
          statusLabel="Volume leader"
        />
        <KpiCard
          label="Slowest borough median"
          value={`${bronx?.median_resolution_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`Bronx vs ${cityMedian.toFixed(1)}h citywide median`}
          status="alert"
          statusLabel="3.2x city median"
        />
        <KpiCard
          label="Bronx open overdue rate"
          value={`${bronx?.open_overdue_rate_pct?.toFixed(1) ?? "N/A"}%`}
          anchor={`Closed SLA compliance ${bronx?.closed_sla_compliance_pct?.toFixed(1) ?? "N/A"}% (lowest)`}
          status="alert"
          statusLabel="Highest strain"
        />
        <KpiCard
          label="Critical dual-risk ZIPs"
          value={`${criticalZipCount}`}
          anchor="High demand AND slow resolution (z >= 0.5, n >= 50)"
          status="warn"
          statusLabel="Priority targets"
        />
      </div>

      {/* Layer 2: Honest Single-Axis Borough Resolution (5 cols) + ZIP Hotspot Quadrant Scatter (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-5"
          title="Bronx and Manhattan exceed citywide median resolution"
          question="Single-axis horizontal comparison (no dual-axis distortion); dashed line marks 7.0h citywide median"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...validBoroughs].sort(
                  (a, b) => (b.median_resolution_hours ?? 0) - (a.median_resolution_hours ?? 0)
                )}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
              >
                <CartesianGrid horizontal={false} stroke="#EEF2F6" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} unit="h" axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="borough" tick={{ fontSize: 11, fill: "#0F172A" }} width={92} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <ReferenceLine x={cityMedian} stroke="#0F172A" strokeDasharray="4 4" />
                <Bar dataKey="median_resolution_hours" name="Median resolution (h)" radius={[0, 4, 4, 0]}>
                  {[...validBoroughs]
                    .sort((a, b) => (b.median_resolution_hours ?? 0) - (a.median_resolution_hours ?? 0))
                    .map((b) => (
                      <Cell
                        key={b.borough}
                        fill={(b.median_resolution_hours ?? 0) > cityMedian ? "#B91C1C" : "#94A3B8"}
                      />
                    ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-7"
          title="ZIP code hotspot quadrants isolate high-demand, slow-resolution zones"
          question="Red dots in upper-right quadrant have both Demand Z-Score >= 0.5 and Resolution Z-Score >= 0.5"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                <CartesianGrid stroke="#EEF2F6" />
                <XAxis type="number" dataKey="demand_zscore" name="Demand Z-Score" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="resolution_zscore" name="Resolution Z-Score" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }}
                  formatter={(value: unknown, name: string) => [String(value), name]}
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload as { incident_zip?: string; borough?: string; dominant_problem?: string } | undefined;
                    return p ? `ZIP ${p.incident_zip} (${p.borough}) | ${p.dominant_problem}` : "";
                  }}
                />
                <ReferenceLine x={0.5} stroke="#94A3B8" strokeDasharray="4 4" />
                <ReferenceLine y={0.5} stroke="#94A3B8" strokeDasharray="4 4" />
                <Scatter data={filteredHotspots} name="ZIP codes">
                  {filteredHotspots.map((entry) => (
                    <Cell
                      key={`${entry.borough}-${entry.incident_zip}`}
                      fill={QUAD_COLORS[entry.hotspot_quadrant] ?? "#93C5FD"}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      {/* Layer 3: Top Recurring Clusters */}
      <SectionPanel
        title="Top recurring ZIP-problem clusters"
        question="Ranked by total requests and daily frequency; median inter-arrival under 25 minutes in top clusters"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
                <th className="py-2.5 pr-4 font-medium">Borough</th>
                <th className="py-2.5 px-3 font-medium">ZIP</th>
                <th className="py-2.5 px-3 font-medium">Problem</th>
                <th className="py-2.5 px-3 font-medium text-right">Requests</th>
                <th className="py-2.5 px-3 font-medium text-right">Req / day</th>
                <th className="py-2.5 px-3 font-medium text-right">Inter-arrival (h)</th>
                <th className="py-2.5 pl-3 font-medium text-right">Median resolution (h)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredRecurrence.slice(0, 12).map((row) => (
                <tr key={`${row.borough}-${row.incident_zip}-${row.problem}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{row.borough}</td>
                  <td className="py-2.5 px-3">{row.incident_zip}</td>
                  <td className="py-2.5 px-3">{row.problem}</td>
                  <td className="py-2.5 px-3 text-right">{row.total_requests.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">{row.requests_per_active_day.toFixed(1)}</td>
                  <td className="py-2.5 px-3 text-right">
                    {row.median_hours_between_requests !== null
                      ? row.median_hours_between_requests.toFixed(2)
                      : "N/A"}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {row.median_resolution_hours !== null ? row.median_resolution_hours.toFixed(1) : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      <ExceptionWatchlist
        title={`Dual-risk ZIP hotspot watchlist (${selectedBorough})`}
        subtitle="Auto-flagged ZIP codes in the Critical quadrant (both Demand Z-Score >= 0.5 and Resolution Z-Score >= 0.5)"
        flags={geoWatchFlags}
      />
    </div>
  );
}
