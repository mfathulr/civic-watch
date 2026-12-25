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
import { PageHeader } from "../components/PageHeader";
import { SectionPanel } from "../components/SectionPanel";
import { getChartTheme } from "../theme";
import type { DashboardBundle, SurvivalSummaryItem } from "../types";

type AgencySortKey =
  | "total_requests"
  | "median_resolution_hours"
  | "oe_ratio"
  | "open_requests"
  | "prioritization_index_0_100";

function censoringBiasPct(item?: SurvivalSummaryItem): number | null {
  if (!item || !item.km_median_hours || !item.naive_closed_median_hours) return null;
  if (item.naive_closed_median_hours <= 0) return null;
  return (
    (100 * (item.km_median_hours - item.naive_closed_median_hours)) /
    item.naive_closed_median_hours
  );
}

export function AgencyPerformance({
  data,
  isDark,
  onDrillAgency,
}: {
  data: DashboardBundle;
  isDark: boolean;
  onDrillAgency: (agencyCode: string) => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [sortKey, setSortKey] = useState<AgencySortKey>("total_requests");
  const [sortAsc, setSortAsc] = useState(false);
  const ct = getChartTheme(isDark);

  const curveColors = isDark
    ? ["#E6EDF3", "#F87171", "#FBBF24", "#60A5FA", "#8B949E"]
    : ["#0F2537", "#B91C1C", "#B45309", "#1D4ED8", "#64748B"];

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

  const survivalTitle =
    topOpen72 && lowestOpen72
      ? `${((topOpen72.prob_still_open_72h ?? 0) * 100).toFixed(1)}% of ${topOpen72.agency_code} requests remain open after 72h, vs ${((lowestOpen72.prob_still_open_72h ?? 0) * 100).toFixed(1)}% for ${lowestOpen72.agency_code}`
      : "Time-to-close survival curves (0-168h)";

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
      <PageHeader
        title="Agency performance"
        meta="Right-censored time-to-close survival and case-mix-adjusted benchmarking | Observational comparisons do not measure staff productivity"
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--cw-ink-secondary)]">
            Agency group
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="border border-[var(--cw-border)] rounded-lg px-3 py-1.5 text-xs bg-[var(--cw-surface)] text-[var(--cw-ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cw-accent)]"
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
          label={`${topBias2?.agency_code ?? "Top"} survival median`}
          value={`${topBias2?.km_median_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`vs ${topBias2?.naive_closed_median_hours?.toFixed(1) ?? "N/A"}h closed-only (+${((topBias2?.km_median_hours ?? 0) - (topBias2?.naive_closed_median_hours ?? 0)).toFixed(1)}h open-queue gap)`}
          status="alert"
          statusLabel={`${topBias2?.censoring_rate_pct.toFixed(1) ?? "0"}% open`}
        />
        <KpiCard
          label={`${topBias1?.agency_code ?? "Second"} survival median`}
          value={`${topBias1?.km_median_hours?.toFixed(1) ?? "N/A"}h`}
          anchor={`vs ${topBias1?.naive_closed_median_hours?.toFixed(1) ?? "N/A"}h closed-only (+${((topBias1?.km_median_hours ?? 0) - (topBias1?.naive_closed_median_hours ?? 0)).toFixed(1)}h open-queue gap)`}
          status="warn"
          statusLabel={`${topBias1?.censoring_rate_pct.toFixed(1) ?? "0"}% open`}
        />
        <KpiCard
          label="Highest case-mix O/E ratio"
          value={`${highestOeAgency?.oe_ratio?.toFixed(2) ?? "N/A"}x`}
          anchor={`${highestOeAgency?.agency_code ?? "N/A"} vs 1.00x citywide category expectation`}
          status="alert"
          statusLabel="Above expected time"
        />
        <KpiCard
          label="Highest workload pressure"
          value={`${highestPressureAgency?.prioritization_index_0_100?.toFixed(1) ?? "N/A"} / 100`}
          anchor={`${highestPressureAgency?.agency_code ?? "N/A"} triage index (volume, backlog, overdue)`}
          status="alert"
          statusLabel={highestPressureAgency?.pressure_tier ?? "High"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-7"
          title={survivalTitle}
          question="Share of service requests still open over elapsed hours when unresolved requests are retained via Kaplan-Meier estimation"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={survivalPlotData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={ct.grid} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  unit="h"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: ct.tick }}
                  unit="%"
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
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: ct.tick }} />
                <ReferenceLine
                  y={50}
                  stroke={ct.refLine}
                  strokeDasharray="4 4"
                  label={{
                    value: "50% median line",
                    position: "insideTopRight",
                    fontSize: 11,
                    fill: ct.tick,
                  }}
                />
                <ReferenceLine x={72} stroke={ct.axis} strokeDasharray="3 3" />
                {data.survival_top_agencies.map((ag, idx) => (
                  <Line
                    key={ag}
                    type="stepAfter"
                    dataKey={ag}
                    name={ag}
                    stroke={curveColors[idx % curveColors.length]}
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
          title="Case-mix-adjusted Observed-to-Expected (O/E) ratio"
          question="Values below 1.0x resolve faster than expected for the agency's case mix; above 1.0x resolve slower"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={casemixChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid horizontal={false} stroke={ct.grid} />
                <XAxis type="number" tick={{ fontSize: 11, fill: ct.tick }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="agency_code"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  width={58}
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
                <ReferenceLine x={1.0} stroke={ct.primary} strokeDasharray="4 4" />
                <Bar dataKey="oe_ratio" name="O/E ratio" radius={[0, 4, 4, 0]}>
                  {casemixChartData.map((entry) => (
                    <Cell
                      key={entry.agency_code}
                      fill={(entry.oe_ratio ?? 1) <= 1.0 ? ct.good : ct.alert}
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
        question="Select column headers to sort; click any agency row to inspect its backlog and SLA details"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--cw-border)] text-left text-xs text-[var(--cw-ink-muted)]">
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
                      className="inline-flex items-center gap-1 hover:text-[var(--cw-ink-primary)] cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 pl-3 font-medium text-right">Priority tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cw-row-border)] tabular-nums">
              {filteredAgencies.map((ag) => (
                <tr
                  key={ag.agency_code}
                  onClick={() => onDrillAgency(ag.agency_code)}
                  className="hover:bg-[var(--cw-surface-alt)] cursor-pointer"
                  title={`View ${ag.agency_code} in Backlog & SLA`}
                >
                  <td className="py-2.5 pr-4 font-medium text-[var(--cw-accent)] hover:underline">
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
                          ? "bg-[var(--cw-alert-soft)] text-[var(--cw-alert)]"
                          : ag.pressure_tier === "Medium"
                            ? "bg-[var(--cw-warn-soft)] text-[var(--cw-warn)]"
                            : "bg-[var(--cw-surface-subtle)] text-[var(--cw-ink-secondary)]"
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
        subtitle="Agencies in the current selection exceeding 1.20x case-mix O/E ratio or 55 workload pressure index"
        flags={agencyWatchFlags}
      />
    </div>
  );
}
