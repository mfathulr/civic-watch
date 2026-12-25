import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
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
import { ExceptionWatchlist, type WatchlistFlag } from "../components/ExceptionWatchlist";
import { KpiCard } from "../components/KpiCard";
import { SectionPanel } from "../components/SectionPanel";
import { StoryHeader } from "../components/StoryHeader";
import type { DashboardBundle, SurvivalSummaryItem } from "../types";

const CURVE_COLORS = ["#0F2537", "#B91C1C", "#B45309", "#1D4ED8", "#64748B"];

type AgencySortKey =
  | "total_requests"
  | "median_resolution_hours"
  | "oe_ratio"
  | "open_requests"
  | "prioritization_index_0_100";

function censoringBiasPct(item?: SurvivalSummaryItem): number | null {
  if (!item || !item.km_median_hours || !item.naive_closed_median_hours) return null;
  if (item.naive_closed_median_hours <= 0) return null;
  return (100 * (item.km_median_hours - item.naive_closed_median_hours)) / item.naive_closed_median_hours;
}

export function AgencyPerformance({
  data,
  onDrillAgency,
}: {
  data: DashboardBundle;
  onDrillAgency: (agencyCode: string) => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [sortKey, setSortKey] = useState<AgencySortKey>("total_requests");
  const [sortAsc, setSortAsc] = useState(false);

  const groups = useMemo(() => {
    const unique = Array.from(new Set(data.agency_performance.map((a) => a.agency_group)));
    return ["ALL", ...unique.sort()];
  }, [data.agency_performance]);

  const filteredAgencies = useMemo(() => {
    const base =
      selectedGroup === "ALL"
        ? data.agency_performance
        : data.agency_performance.filter((a) => a.agency_group === selectedGroup);
    return [...base].sort((a, b) => {
      const av = a[sortKey] ?? -1;
      const bv = b[sortKey] ?? -1;
      return sortAsc ? av - bv : bv - av;
    });
  }, [data.agency_performance, selectedGroup, sortAsc, sortKey]);

  const toggleSort = (key: AgencySortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const casemixChartData = useMemo(
    () =>
      filteredAgencies
        .filter((a) => a.oe_ratio !== null)
        .sort((a, b) => (b.oe_ratio ?? 0) - (a.oe_ratio ?? 0)),
    [filteredAgencies]
  );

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

  // Dynamic survival diagnostics computed strictly from data
  const sortedByBias = useMemo(
    () =>
      [...data.survival_summaries]
        .filter((s) => censoringBiasPct(s) !== null)
        .sort((a, b) => (censoringBiasPct(b) ?? 0) - (censoringBiasPct(a) ?? 0)),
    [data.survival_summaries]
  );
  const topBias1 = sortedByBias[0];
  const topBias2 = sortedByBias[1];
  const topOpen72 = useMemo(
    () =>
      [...data.survival_summaries].sort(
        (a, b) => (b.prob_still_open_72h ?? 0) - (a.prob_still_open_72h ?? 0)
      )[0],
    [data.survival_summaries]
  );
  const lowestOpen72 = useMemo(
    () =>
      [...data.survival_summaries].sort(
        (a, b) => (a.prob_still_open_72h ?? 1) - (b.prob_still_open_72h ?? 1)
      )[0],
    [data.survival_summaries]
  );
  const highestOeAgency = useMemo(
    () =>
      [...data.agency_performance]
        .filter((a) => a.oe_ratio !== null)
        .sort((a, b) => (b.oe_ratio ?? 0) - (a.oe_ratio ?? 0))[0],
    [data.agency_performance]
  );
  const highestPressureAgency = useMemo(
    () =>
      [...data.agency_performance]
        .filter((a) => a.prioritization_index_0_100 !== null)
        .sort((a, b) => (b.prioritization_index_0_100 ?? 0) - (a.prioritization_index_0_100 ?? 0))[0],
    [data.agency_performance]
  );

  const dynamicHeadline =
    topBias1 && topBias2
      ? `Ignoring open requests understates ${topBias1.agency_code} median time by ${(censoringBiasPct(topBias1) ?? 0).toFixed(0)}% and ${topBias2.agency_code} by ${(censoringBiasPct(topBias2) ?? 0).toFixed(0)}%`
      : "Right-censored survival analysis and case-mix agency benchmarking";

  const survivalTitle =
    topOpen72 && lowestOpen72
      ? `${((topOpen72.prob_still_open_72h ?? 0) * 100).toFixed(1)}% of ${topOpen72.agency_code} requests remain open after 72h, vs ${((lowestOpen72.prob_still_open_72h ?? 0) * 100).toFixed(1)}% for ${lowestOpen72.agency_code}`
      : "Kaplan-Meier survival curves (0-168h)";

  const agencyWatchFlags: WatchlistFlag[] = useMemo(
    () =>
      filteredAgencies
        .filter((a) => (a.oe_ratio ?? 0) > 1.2 || (a.prioritization_index_0_100 ?? 0) >= 55)
        .map((a) => ({
          entity: a.agency_code,
          severity:
            (a.oe_ratio ?? 0) >= 1.5 || (a.prioritization_index_0_100 ?? 0) >= 55
              ? "Critical"
              : "Watch",
          metricLabel: "Case-mix O/E ratio",
          observed: `${a.oe_ratio?.toFixed(2) ?? "N/A"}x (median ${a.median_resolution_hours?.toFixed(1) ?? "N/A"}h vs expected ${a.expected_casemix_hours?.toFixed(1) ?? "N/A"}h)`,
          threshold: "<= 1.20x O/E",
        })),
    [filteredAgencies]
  );

  return (
    <div className="space-y-8">
      <StoryHeader
        chapter="Agency performance and survival diagnostics"
        headline={dynamicHeadline}
        context="Right-censored Kaplan-Meier curves and case-mix O/E standardization separate workflow complexity from raw average speed. Observational comparisons never measure employee productivity."
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
            Agency group
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="border border-[#CBD5E1] rounded-lg px-3 py-1.5 text-xs bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label={`${topBias2?.agency_code ?? "Top"} KM median`}
          value={`${topBias2?.km_median_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`vs ${topBias2?.naive_closed_median_hours?.toFixed(1) ?? "N/A"}h naive (+${((topBias2?.km_median_hours ?? 0) - (topBias2?.naive_closed_median_hours ?? 0)).toFixed(1)}h bias)`}
          status="alert"
          statusLabel={`${topBias2?.censoring_rate_pct.toFixed(1) ?? "0"}% censored`}
        />
        <KpiCard
          label={`${topBias1?.agency_code ?? "Second"} KM median`}
          value={`${topBias1?.km_median_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`vs ${topBias1?.naive_closed_median_hours?.toFixed(1) ?? "N/A"}h naive (+${((topBias1?.km_median_hours ?? 0) - (topBias1?.naive_closed_median_hours ?? 0)).toFixed(1)}h bias)`}
          status="warn"
          statusLabel={`${topBias1?.censoring_rate_pct.toFixed(1) ?? "0"}% censored`}
        />
        <KpiCard
          label="Highest case-mix O/E ratio"
          value={`${highestOeAgency?.oe_ratio?.toFixed(2) ?? "N/A"}x`}
          anchor={`${highestOeAgency?.agency_code ?? "N/A"} vs 1.00x citywide problem-group expectation`}
          status="alert"
          statusLabel="Slower than mix"
        />
        <KpiCard
          label="Top workload pressure score"
          value={`${highestPressureAgency?.prioritization_index_0_100?.toFixed(1) ?? "N/A"} / 100`}
          anchor={`${highestPressureAgency?.agency_code ?? "N/A"} descriptive triage score (not staffing)`}
          status="alert"
          statusLabel={highestPressureAgency?.pressure_tier ?? "High"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-7"
          title={survivalTitle}
          question="Question: What share of requests remain unresolved at 24h, 72h, and 168h when open requests are properly right-censored?"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={survivalPlotData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EEF2F6" />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  unit="h"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <ReferenceLine
                  y={50}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={{ value: "50% median line", position: "insideTopRight", fontSize: 11, fill: "#64748B" }}
                />
                <ReferenceLine x={72} stroke="#CBD5E1" strokeDasharray="3 3" />
                {data.survival_top_agencies.map((ag, idx) => (
                  <Line
                    key={ag}
                    type="stepAfter"
                    dataKey={ag}
                    name={ag}
                    stroke={CURVE_COLORS[idx % CURVE_COLORS.length]}
                    strokeWidth={ag === topOpen72?.agency_code ? 2.8 : 1.8}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-5"
          title="Case-mix O/E ratio separates fast responders from complex workflows"
          question="Below 1.0x = faster than expected for problem mix; above 1.0x = slower"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={casemixChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid horizontal={false} stroke="#EEF2F6" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="agency_code"
                  tick={{ fontSize: 11, fill: "#0F172A" }}
                  width={58}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <ReferenceLine x={1.0} stroke="#0F172A" strokeDasharray="4 4" />
                <Bar dataKey="oe_ratio" name="O/E ratio" radius={[0, 4, 4, 0]}>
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
      </div>

      <SectionPanel
        title="Agency benchmark scorecard"
        question="Click column headers to sort; click any agency row to drill into Backlog & SLA"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
                <th className="py-2.5 pr-4 font-medium">Agency</th>
                {(
                  [
                    ["total_requests", "Requests"],
                    ["median_resolution_hours", "Median (h)"],
                    ["oe_ratio", "O/E ratio"],
                    ["open_requests", "Open queue"],
                    ["prioritization_index_0_100", "Pressure index"],
                  ] as [AgencySortKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="py-2.5 px-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 pl-3 font-medium text-right">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredAgencies.map((ag) => (
                <tr
                  key={ag.agency_code}
                  onClick={() => onDrillAgency(ag.agency_code)}
                  className="hover:bg-[#F8FAFC] cursor-pointer"
                  title={`Inspect ${ag.agency_code} in Backlog & SLA`}
                >
                  <td className="py-2.5 pr-4 font-medium text-[#1D4ED8] hover:underline">
                    {ag.agency_code}
                  </td>
                  <td className="py-2.5 px-3 text-right">{ag.total_requests.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">
                    {ag.median_resolution_hours !== null
                      ? ag.median_resolution_hours.toFixed(1)
                      : "N/A"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium">
                    {ag.oe_ratio !== null ? `${ag.oe_ratio.toFixed(2)}x` : "N/A"}
                  </td>
                  <td className="py-2.5 px-3 text-right">{ag.open_requests.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">
                    {ag.prioritization_index_0_100 !== null
                      ? ag.prioritization_index_0_100.toFixed(1)
                      : "N/A"}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium ${
                        ag.pressure_tier === "High"
                          ? "bg-[#FEF2F2] text-[#B91C1C]"
                          : ag.pressure_tier === "Medium"
                            ? "bg-[#FFFBEB] text-[#B45309]"
                            : "bg-[#F1F5F9] text-[#475569]"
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

      <ExceptionWatchlist
        title={`Case-mix exception watchlist (${selectedGroup})`}
        subtitle="Auto-flagged agencies in the selected group with O/E ratio > 1.20x or pressure index >= 55"
        flags={agencyWatchFlags}
      />
    </div>
  );
}
