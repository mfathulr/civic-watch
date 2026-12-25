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
import { NycHotspotMap } from "../components/NycHotspotMap";
import { PageHeader } from "../components/PageHeader";
import { SectionPanel } from "../components/SectionPanel";
import { getChartTheme } from "../theme";
import type { DashboardBundle } from "../types";

export function GeographicIntel({
  data,
  isDark,
}: {
  data: DashboardBundle;
  isDark: boolean;
}) {
  const [selectedBorough, setSelectedBorough] = useState<string>("ALL");
  const ct = getChartTheme(isDark);

  const quadColors: Record<string, string> = {
    "Critical: High Demand + Slow Resolution": ct.alert,
    "High Demand + Normal/Fast Resolution": ct.warn,
    "Lower Demand + Slow Resolution": ct.barSecondary,
    Baseline: ct.accent,
  };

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

  const topVolumeBorough = validBoroughs[0];
  const slowestBorough = useMemo(
    () =>
      [...validBoroughs].sort(
        (a, b) => (b.median_resolution_hours ?? 0) - (a.median_resolution_hours ?? 0)
      )[0],
    [validBoroughs]
  );

  const criticalZipCount = filteredHotspots.filter(
    (z) => z.hotspot_quadrant === "Critical: High Demand + Slow Resolution"
  ).length;
  const cityMedian = data.executive_kpis.median_resolution_hours;
  const ratioVsCity =
    slowestBorough?.median_resolution_hours && cityMedian > 0
      ? slowestBorough.median_resolution_hours / cityMedian
      : null;

  const geoWatchFlags: WatchlistFlag[] = useMemo(
    () =>
      filteredHotspots
        .filter((z) => z.hotspot_quadrant === "Critical: High Demand + Slow Resolution")
        .slice(0, 6)
        .map((z) => ({
          entity: `ZIP ${z.incident_zip} (${z.borough})`,
          severity: "Critical",
          metricLabel: `Primary issue: ${z.dominant_problem}`,
          observed: `${z.total_requests.toLocaleString()} requests | ${z.median_resolution_hours.toFixed(1)}h median`,
          threshold: "High-demand & slow-resolution threshold",
        })),
    [filteredHotspots]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Geographic intelligence"
        meta="Borough and ZIP code service patterns | Raw counts are not population-adjusted; repeated requests in a ZIP do not necessarily indicate the same physical incident"
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--cw-ink-secondary)]">
            Borough
            <select
              value={selectedBorough}
              onChange={(e) => setSelectedBorough(e.target.value)}
              className="border border-[var(--cw-border)] rounded-lg px-3 py-1.5 text-xs bg-[var(--cw-surface)] text-[var(--cw-ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cw-accent)]"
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Highest demand borough"
          value={topVolumeBorough?.borough ?? "N/A"}
          anchor={`${topVolumeBorough?.total_requests.toLocaleString() ?? "0"} requests (${topVolumeBorough?.demand_share_pct.toFixed(1) ?? "0"}% share)`}
          status="neutral"
          statusLabel="Volume leader"
        />
        <KpiCard
          label="Slowest borough median"
          value={`${slowestBorough?.median_resolution_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`${slowestBorough?.borough ?? "N/A"} vs ${cityMedian.toFixed(1)}h citywide median`}
          status="alert"
          statusLabel={ratioVsCity ? `${ratioVsCity.toFixed(1)}x city median` : "Elevated"}
        />
        <KpiCard
          label={`${slowestBorough?.borough ?? "Borough"} open overdue rate`}
          value={`${slowestBorough?.open_overdue_rate_pct?.toFixed(1) ?? "N/A"}%`}
          anchor={`Closed SLA attainment ${slowestBorough?.closed_sla_compliance_pct?.toFixed(1) ?? "N/A"}%`}
          status="alert"
          statusLabel="Highest strain"
        />
        <KpiCard
          label={`Priority dual-risk ZIPs (${selectedBorough})`}
          value={`${criticalZipCount}`}
          anchor="Areas combining high volume and slow resolution"
          status={criticalZipCount > 0 ? "warn" : "good"}
          statusLabel="Highlighted on map"
        />
      </div>

      <SectionPanel
        title={`New York City ZIP code service map (${selectedBorough})`}
        question="Marker size reflects request volume; select any ZIP code to review resolution speed, SLA attainment, and primary service issue"
      >
        <NycHotspotMap hotspots={filteredHotspots} />
      </SectionPanel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-5"
          title="Borough median resolution compared against citywide median"
          question={`Dashed reference line indicates the ${cityMedian.toFixed(1)}h citywide median`}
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
                <CartesianGrid horizontal={false} stroke={ct.grid} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  unit="h"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="borough"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  width={92}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${ct.tooltipBorder}`,
                    backgroundColor: ct.tooltipBg,
                    color: ct.tooltipText,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine x={cityMedian} stroke={ct.primary} strokeDasharray="4 4" />
                <Bar dataKey="median_resolution_hours" name="Median resolution (h)" radius={[0, 4, 4, 0]}>
                  {[...validBoroughs]
                    .sort((a, b) => (b.median_resolution_hours ?? 0) - (a.median_resolution_hours ?? 0))
                    .map((b) => (
                      <Cell
                        key={b.borough}
                        fill={(b.median_resolution_hours ?? 0) > cityMedian ? ct.alert : ct.barSecondary}
                      />
                    ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-7"
          title="ZIP code demand vs resolution speed quadrant"
          question="Upper-right quadrant highlights ZIP codes experiencing both elevated request volume and prolonged resolution times"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                <CartesianGrid stroke={ct.grid} />
                <XAxis
                  type="number"
                  dataKey="demand_zscore"
                  name="Demand index"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="resolution_zscore"
                  name="Resolution time index"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${ct.tooltipBorder}`,
                    backgroundColor: ct.tooltipBg,
                    color: ct.tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: string) => [String(value), name]}
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload as {
                      incident_zip?: string;
                      borough?: string;
                      dominant_problem?: string;
                    } | undefined;
                    return p ? `ZIP ${p.incident_zip} (${p.borough}) | ${p.dominant_problem}` : "";
                  }}
                />
                <ReferenceLine x={0.5} stroke={ct.refLine} strokeDasharray="4 4" />
                <ReferenceLine y={0.5} stroke={ct.refLine} strokeDasharray="4 4" />
                <Scatter data={filteredHotspots} name="ZIP codes">
                  {filteredHotspots.map((entry) => (
                    <Cell
                      key={`${entry.borough}-${entry.incident_zip}`}
                      fill={quadColors[entry.hotspot_quadrant] ?? ct.accent}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Recurring service issue clusters by ZIP code"
        question="Ranked by total volume and daily request frequency, with median elapsed time between consecutive reports"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--cw-border)] text-left text-xs text-[var(--cw-ink-muted)]">
                <th className="py-2.5 pr-4 font-medium">Borough</th>
                <th className="py-2.5 px-3 font-medium">ZIP</th>
                <th className="py-2.5 px-3 font-medium">Service category</th>
                <th className="py-2.5 px-3 font-medium text-right">Requests</th>
                <th className="py-2.5 px-3 font-medium text-right">Requests / day</th>
                <th className="py-2.5 px-3 font-medium text-right">Median interval (h)</th>
                <th className="py-2.5 pl-3 font-medium text-right">Median resolution (h)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cw-row-border)] tabular-nums">
              {filteredRecurrence.slice(0, 12).map((row) => (
                <tr key={`${row.borough}-${row.incident_zip}-${row.problem}`} className="hover:bg-[var(--cw-surface-alt)]">
                  <td className="py-2.5 pr-4 font-medium text-[var(--cw-ink-primary)]">{row.borough}</td>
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
                    {row.median_resolution_hours !== null
                      ? row.median_resolution_hours.toFixed(1)
                      : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      <ExceptionWatchlist
        title={`Priority dual-risk ZIP watchlist (${selectedBorough})`}
        subtitle="ZIP codes combining high request volume and prolonged resolution duration"
        flags={geoWatchFlags}
      />
    </div>
  );
}
