import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SectionPanel } from "../components/SectionPanel";
import type { DashboardBundle } from "../types";

const CURVE_COLORS = ["#0F2744", "#1D4ED8", "#047857", "#B45309", "#B91C1C"];

export function AgencyPerformance({ data }: { data: DashboardBundle }) {
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");

  const groups = useMemo(() => {
    const unique = Array.from(new Set(data.agency_performance.map((a) => a.agency_group)));
    return ["ALL", ...unique.sort()];
  }, [data.agency_performance]);

  const filteredAgencies = useMemo(() => {
    if (selectedGroup === "ALL") return data.agency_performance;
    return data.agency_performance.filter((a) => a.agency_group === selectedGroup);
  }, [data.agency_performance, selectedGroup]);

  const casemixChartData = useMemo(
    () =>
      filteredAgencies
        .filter((a) => a.oe_ratio !== null)
        .sort((a, b) => (a.oe_ratio ?? 0) - (b.oe_ratio ?? 0)),
    [filteredAgencies]
  );

  // Merge top-5 Kaplan-Meier curves by hour for multi-line Recharts plotting
  const survivalPlotData = useMemo(() => {
    const agencies = data.survival_top_agencies;
    if (!agencies.length) return [];
    const base = data.survival_curves[agencies[0]] ?? [];
    return base.map((pt, idx) => {
      const row: Record<string, number> = { hour: pt.hour };
      for (const ag of agencies) {
        const agPt = data.survival_curves[ag]?.[idx];
        if (agPt) row[ag] = Number((agPt.survival_prob * 100).toFixed(1));
      }
      return row;
    });
  }, [data.survival_curves, data.survival_top_agencies]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DDE3EA] rounded-md px-4 py-3">
        <p className="text-xs text-[#475569]">
          Observational benchmarking only: differences reflect case-mix and workflows, not employee productivity.
        </p>
        <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
          Agency Group:
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="border border-[#CBD5E1] rounded px-2.5 py-1 text-xs bg-white text-[#0F172A]"
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionPanel
          title="Case-Mix-Adjusted Observed-to-Expected (O/E) Ratio"
          description="Values < 1.0 indicate faster median resolution than expected given problem mix; > 1.0 indicates slower."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={casemixChartData} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="agency_code" tick={{ fontSize: 11 }} width={64} />
                <Tooltip />
                <ReferenceLine x={1.0} stroke="#0F172A" strokeDasharray="4 4" />
                <Bar dataKey="oe_ratio" name="O/E Ratio" radius={[0, 2, 2, 0]}>
                  {casemixChartData.map((entry) => (
                    <Cell
                      key={entry.agency_code}
                      fill={(entry.oe_ratio ?? 1) <= 1.0 ? "#047857" : "#B91C1C"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          title="Kaplan-Meier Survival Curves: Probability Still Open (0-168h)"
          description="Right-censored time-to-close curves for the 5 highest-volume agencies (open requests included)."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={survivalPlotData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} unit="h" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={50} stroke="#64748B" strokeDasharray="4 4" />
                {data.survival_top_agencies.map((ag, idx) => (
                  <Line
                    key={ag}
                    type="stepAfter"
                    dataKey={ag}
                    name={ag}
                    stroke={CURVE_COLORS[idx % CURVE_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Agency Scorecard: Resolution, Case-Mix O/E & Workload Pressure Index"
        description="Workload Pressure Index (0-100) is a descriptive triage score, not staffing capacity."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#DDE3EA] text-left text-xs text-[#475569]">
                <th className="py-2 pr-3 font-semibold">Agency</th>
                <th className="py-2 px-3 font-semibold text-right">Requests</th>
                <th className="py-2 px-3 font-semibold text-right">Median (h)</th>
                <th className="py-2 px-3 font-semibold text-right">Expected (h)</th>
                <th className="py-2 px-3 font-semibold text-right">O/E Ratio</th>
                <th className="py-2 px-3 font-semibold text-right">Open Backlog</th>
                <th className="py-2 px-3 font-semibold text-right">Pressure Index</th>
                <th className="py-2 pl-3 font-semibold text-right">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredAgencies.map((ag) => (
                <tr key={ag.agency_code} className="hover:bg-[#F8FAFC]">
                  <td className="py-2 pr-3 font-medium text-[#0F172A]">{ag.agency_code}</td>
                  <td className="py-2 px-3 text-right">{ag.total_requests.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{ag.median_resolution_hours ?? "N/A"}</td>
                  <td className="py-2 px-3 text-right">{ag.expected_casemix_hours ?? "N/A"}</td>
                  <td className="py-2 px-3 text-right font-medium">{ag.oe_ratio ?? "N/A"}</td>
                  <td className="py-2 px-3 text-right">{ag.open_requests.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{ag.prioritization_index_0_100 ?? "N/A"}</td>
                  <td className="py-2 pl-3 text-right">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        ag.pressure_tier === "High"
                          ? "bg-red-50 text-[#B91C1C]"
                          : ag.pressure_tier === "Medium"
                            ? "bg-amber-50 text-[#B45309]"
                            : "bg-slate-100 text-[#475569]"
                      }`}
                    >
                      {ag.pressure_tier ?? "N/A"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>
    </div>
  );
}
