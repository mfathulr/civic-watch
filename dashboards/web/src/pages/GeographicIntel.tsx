import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SectionPanel } from "../components/SectionPanel";
import type { DashboardBundle } from "../types";

const QUAD_COLORS: Record<string, string> = {
  "Critical: High Demand + Slow Resolution": "#B91C1C",
  "High Demand + Normal/Fast Resolution": "#B45309",
  "Lower Demand + Slow Resolution": "#6D28D9",
  Baseline: "#1D4ED8",
};

export function GeographicIntel({ data }: { data: DashboardBundle }) {
  const [selectedBorough, setSelectedBorough] = useState<string>("ALL");

  const boroughs = useMemo(
    () => ["ALL", ...data.borough_performance.filter((b) => b.borough !== "UNSPECIFIED").map((b) => b.borough)],
    [data.borough_performance]
  );

  const filteredHotspots = useMemo(() => {
    if (selectedBorough === "ALL") return data.zip_hotspots;
    return data.zip_hotspots.filter((z) => z.borough === selectedBorough);
  }, [data.zip_hotspots, selectedBorough]);

  const filteredRecurrence = useMemo(() => {
    if (selectedBorough === "ALL") return data.recurrence_top;
    return data.recurrence_top.filter((r) => r.borough === selectedBorough);
  }, [data.recurrence_top, selectedBorough]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DDE3EA] rounded-md px-4 py-3">
        <p className="text-xs text-[#475569]">
          Raw request counts are not population-normalized. Recurring requests in a ZIP do not establish identical physical incidents.
        </p>
        <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
          Filter Borough:
          <select
            value={selectedBorough}
            onChange={(e) => setSelectedBorough(e.target.value)}
            className="border border-[#CBD5E1] rounded px-2.5 py-1 text-xs bg-white text-[#0F172A]"
          >
            {boroughs.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionPanel
          title="Borough Demand & Median Resolution Time"
          description="Valid NYC coordinate coverage exceeds 97% across all five boroughs."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.borough_performance.filter((b) => b.borough !== "UNSPECIFIED")}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="borough" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="h" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="left" dataKey="total_requests" name="Total Requests" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
                <Bar yAxisId="right" dataKey="median_resolution_hours" name="Median Resolution (h)" fill="#B91C1C" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          title="ZIP Code Hotspot Quadrants (Demand vs Resolution Z-Score)"
          description="Upper-right quadrant (red) marks ZIPs with both high demand and slow resolution (n >= 50)."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" dataKey="demand_zscore" name="Demand Z-Score" tick={{ fontSize: 11 }} />
                <YAxis type="number" dataKey="resolution_zscore" name="Resolution Z-Score" tick={{ fontSize: 11 }} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  formatter={(value: unknown, name: string) => [String(value), name]}
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload as { incident_zip?: string; borough?: string; dominant_problem?: string } | undefined;
                    return p ? `ZIP ${p.incident_zip} (${p.borough}) - ${p.dominant_problem}` : "";
                  }}
                />
                <ReferenceLine x={0.5} stroke="#64748B" strokeDasharray="4 4" />
                <ReferenceLine y={0.5} stroke="#64748B" strokeDasharray="4 4" />
                <Scatter data={filteredHotspots} name="ZIP Codes">
                  {filteredHotspots.map((entry) => (
                    <Cell
                      key={`${entry.borough}-${entry.incident_zip}`}
                      fill={QUAD_COLORS[entry.hotspot_quadrant] ?? "#1D4ED8"}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Top Recurring ZIP-Problem Clusters"
        description="Ranked by total recurring volume and requests per active day with median inter-arrival time."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#DDE3EA] text-left text-xs text-[#475569]">
                <th className="py-2 pr-3 font-semibold">Borough</th>
                <th className="py-2 px-3 font-semibold">ZIP</th>
                <th className="py-2 px-3 font-semibold">Problem</th>
                <th className="py-2 px-3 font-semibold text-right">Requests</th>
                <th className="py-2 px-3 font-semibold text-right">Req / Active Day</th>
                <th className="py-2 px-3 font-semibold text-right">Median Inter-Arrival (h)</th>
                <th className="py-2 pl-3 font-semibold text-right">Median Resolution (h)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredRecurrence.map((row) => (
                <tr key={`${row.borough}-${row.incident_zip}-${row.problem}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-2 pr-3 font-medium text-[#0F172A]">{row.borough}</td>
                  <td className="py-2 px-3">{row.incident_zip}</td>
                  <td className="py-2 px-3">{row.problem}</td>
                  <td className="py-2 px-3 text-right">{row.total_requests.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{row.requests_per_active_day}</td>
                  <td className="py-2 px-3 text-right">{row.median_hours_between_requests ?? "N/A"}</td>
                  <td className="py-2 pl-3 text-right">{row.median_resolution_hours ?? "N/A"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>
    </div>
  );
}
