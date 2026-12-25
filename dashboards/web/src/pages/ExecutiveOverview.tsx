import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
import type { DashboardBundle } from "../types";

type ExecSortKey =
  | "total_requests"
  | "cohort_closure_rate_pct"
  | "median_resolution_hours"
  | "p90_resolution_hours"
  | "closed_sla_compliance_pct";

export function ExecutiveOverview({
  data,
  isDark,
  onDrillAgency,
}: {
  data: DashboardBundle;
  isDark: boolean;
  onDrillAgency: (agencyCode: string) => void;
}) {
  const [sortKey, setSortKey] = useState<ExecSortKey>("total_requests");
  const [sortAsc, setSortAsc] = useState(false);
  const ct = getChartTheme(isDark);

  const kpi = data.executive_kpis;
  const avgDaily = Math.round(
    data.demand_daily.reduce((sum, d) => sum + d.new_requests, 0) /
      Math.max(data.demand_daily.length, 1)
  );
  const top5Share = data.problem_pareto[4]?.cumulative_share_pct ?? 0;

  const sortedAgencies = useMemo(() => {
    return [...data.agency_performance]
      .sort((a, b) => {
        const av = a[sortKey] ?? -1;
        const bv = b[sortKey] ?? -1;
        return sortAsc ? av - bv : bv - av;
      })
      .slice(0, 8);
  }, [data.agency_performance, sortAsc, sortKey]);

  const toggleSort = (key: ExecSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const exceptionFlags: WatchlistFlag[] = data.agency_performance
    .filter(
      (a) =>
        (a.prioritization_index_0_100 ?? 0) >= 55 ||
        (a.closed_sla_compliance_pct !== null && a.closed_sla_compliance_pct < 60) ||
        (a.open_overdue_rate_pct !== null &&
          a.open_overdue_rate_pct >= 25 &&
          a.overdue_open_requests >= 50)
    )
    .slice(0, 6)
    .map((a) => ({
      entity: `${a.agency_code} (${a.agency_group})`,
      severity: (a.prioritization_index_0_100 ?? 0) >= 55 ? "Critical" : "Watch",
      metricLabel: "SLA compliance & overdue backlog",
      observed: `${a.closed_sla_compliance_pct !== null ? `${a.closed_sla_compliance_pct.toFixed(1)}%` : "N/A"} SLA | ${a.overdue_open_requests.toLocaleString()} overdue open`,
      threshold: ">= 60% SLA, pressure index < 55",
    }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Executive overview"
        meta={`Reporting period ${kpi.window_start} to ${kpi.window_end} | Closed-cohort outcomes reported separately from active open backlog`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total service requests"
          value={kpi.total_requests.toLocaleString()}
          anchor={`Average ${avgDaily.toLocaleString()} requests/day across ${data.demand_daily.length} days`}
          status="neutral"
          statusLabel="Reporting window"
        />
        <KpiCard
          label="Cohort closure rate"
          value={`${kpi.cohort_closure_rate_pct.toFixed(1)}%`}
          anchor={`${kpi.closed_requests.toLocaleString()} closed | median ${kpi.median_resolution_hours.toFixed(1)}h`}
          status={kpi.cohort_closure_rate_pct >= 85 ? "good" : "warn"}
          statusLabel={kpi.cohort_closure_rate_pct >= 85 ? "Above 85% norm" : "Below 85% norm"}
        />
        <KpiCard
          label="Active open backlog"
          value={kpi.open_backlog.toLocaleString()}
          anchor={`${kpi.open_overdue_rate_pct.toFixed(1)}% of SLA-covered open queue is overdue`}
          status={kpi.open_overdue_rate_pct >= 20 ? "alert" : "warn"}
          statusLabel="Current queue"
        />
        <KpiCard
          label="Closed SLA attainment"
          value={`${kpi.closed_sla_compliance_pct.toFixed(1)}%`}
          anchor={`Measured across ${kpi.sla_coverage_pct.toFixed(1)}% SLA-covered requests`}
          status={kpi.closed_sla_compliance_pct >= 80 ? "good" : "warn"}
          statusLabel={kpi.closed_sla_compliance_pct >= 80 ? "Above 80% target" : "Below target"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-8"
          title="Daily service inflow, closures, and end-of-day open backlog"
          question="Compares daily request arrivals against closures alongside reconstructed historical backlog"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={data.backlog_city_daily}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke={ct.grid} />
                <XAxis
                  dataKey="snapshot_date"
                  tick={{ fontSize: 11, fill: ct.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: ct.tick }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${ct.tooltipBorder}`,
                    backgroundColor: ct.tooltipBg,
                    color: ct.tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: string) => [
                    Number(value).toLocaleString(),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: ct.tick }} />
                <ReferenceLine
                  y={avgDaily}
                  stroke={ct.refLine}
                  strokeDasharray="4 4"
                  label={{
                    value: `Avg daily inflow (${avgDaily.toLocaleString()})`,
                    position: "insideTopRight",
                    fontSize: 11,
                    fill: ct.tick,
                  }}
                />
                <Bar
                  dataKey="inflow_new"
                  name="Daily inflow (new)"
                  fill={ct.barNeutral}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="outflow_closed"
                  name="Daily outflow (closed)"
                  fill={ct.barSecondary}
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="End-of-day open backlog"
                  stroke={ct.alert}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: ct.alert }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-4"
          title={`Top 5 service categories account for ${top5Share.toFixed(1)}% of volume`}
          question="Leading request categories ranked by share of total demand"
        >
          <div className="space-y-3.5">
            {data.problem_pareto.slice(0, 7).map((item) => (
              <div key={item.problem} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--cw-ink-primary)] truncate">
                    {item.problem}
                  </span>
                  <span className="text-[var(--cw-ink-secondary)] tabular-nums shrink-0">
                    {item.total_requests.toLocaleString()} ({item.request_share_pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2 bg-[var(--cw-surface-subtle)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--cw-accent)] rounded-full"
                    style={{ width: `${Math.min(100, item.request_share_pct * 4.5)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 pt-3 border-t border-[var(--cw-row-border)] text-xs text-[var(--cw-ink-muted)] tabular-nums">
            Citywide 90th-percentile resolution is {kpi.p90_resolution_hours.toFixed(0)}h compared to{" "}
            {kpi.median_resolution_hours.toFixed(1)}h median.
          </p>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Agency workload and resolution summary"
        question={`Select column headers to sort; click any agency row to inspect its backlog and SLA details (citywide median: ${kpi.median_resolution_hours.toFixed(1)}h)`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--cw-border)] text-left text-xs text-[var(--cw-ink-muted)]">
                <th className="py-2.5 pr-4 font-medium">Agency</th>
                {(
                  [
                    ["total_requests", "Requests"],
                    ["cohort_closure_rate_pct", "Closure"],
                    ["median_resolution_hours", "Median (h)"],
                    ["p90_resolution_hours", "P90 (h)"],
                    ["closed_sla_compliance_pct", "Closed SLA"],
                  ] as [ExecSortKey, string][]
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
                <th className="py-2.5 pl-3 font-medium text-right">SLA coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cw-row-border)] tabular-nums">
              {sortedAgencies.map((ag) => (
                <tr
                  key={ag.agency_code}
                  onClick={() => onDrillAgency(ag.agency_code)}
                  className="hover:bg-[var(--cw-surface-alt)] cursor-pointer"
                  title={`View ${ag.agency_code} in Backlog & SLA`}
                >
                  <td className="py-2.5 pr-4 font-medium text-[var(--cw-accent)] hover:underline">
                    {ag.agency_code}
                    <span className="block text-xs font-normal text-[var(--cw-ink-muted)] no-underline truncate max-w-xs">
                      {ag.agency_name}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">{ag.total_requests.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">
                    {ag.cohort_closure_rate_pct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {ag.median_resolution_hours !== null
                      ? ag.median_resolution_hours.toFixed(1)
                      : "N/A"}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {ag.p90_resolution_hours !== null ? ag.p90_resolution_hours.toFixed(0) : "N/A"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium">
                    {ag.closed_sla_compliance_pct !== null ? (
                      <span
                        className={
                          ag.closed_sla_compliance_pct < 60
                            ? "text-[var(--cw-alert)]"
                            : ag.closed_sla_compliance_pct >= 85
                              ? "text-[var(--cw-good)]"
                              : "text-[var(--cw-ink-primary)]"
                        }
                      >
                        {ag.closed_sla_compliance_pct.toFixed(1)}%
                      </span>
                    ) : (
                      "N/A"
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right">{ag.sla_coverage_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      <ExceptionWatchlist
        title="Operational watchlist"
        subtitle="Agencies currently exceeding monitoring thresholds for closed SLA attainment (< 60%), overdue share (>= 25%), or workload pressure (>= 55)"
        flags={exceptionFlags}
      />
    </div>
  );
}
