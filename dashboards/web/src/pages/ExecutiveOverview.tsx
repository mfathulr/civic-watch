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
import { SectionPanel } from "../components/SectionPanel";
import { StoryHeader } from "../components/StoryHeader";
import type { DashboardBundle } from "../types";

type ExecSortKey =
  | "total_requests"
  | "cohort_closure_rate_pct"
  | "median_resolution_hours"
  | "p90_resolution_hours"
  | "closed_sla_compliance_pct";

export function ExecutiveOverview({
  data,
  onDrillAgency,
}: {
  data: DashboardBundle;
  onDrillAgency: (agencyCode: string) => void;
}) {
  const [sortKey, setSortKey] = useState<ExecSortKey>("total_requests");
  const [sortAsc, setSortAsc] = useState(false);

  const kpi = data.executive_kpis;
  const topAgency = data.agency_performance[0];
  const secondAgency = data.agency_performance[1];
  const highestOverdueAgency = useMemo(
    () =>
      [...data.agency_performance].sort(
        (a, b) => b.overdue_open_requests - a.overdue_open_requests
      )[0],
    [data.agency_performance]
  );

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

  const headline =
    topAgency && secondAgency && highestOverdueAgency
      ? `${topAgency.agency_code} and ${secondAgency.agency_code} absorb ${(topAgency.workload_share_pct + secondAgency.workload_share_pct).toFixed(0)}% of demand, while ${highestOverdueAgency.agency_code} holds ${highestOverdueAgency.overdue_open_requests.toLocaleString()} overdue open requests`
      : `${kpi.total_requests.toLocaleString()} requests processed with ${kpi.cohort_closure_rate_pct.toFixed(1)}% cohort closure`;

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
      metricLabel: "Closed SLA / Overdue queue",
      observed: `${a.closed_sla_compliance_pct !== null ? `${a.closed_sla_compliance_pct.toFixed(1)}%` : "N/A"} SLA | ${a.overdue_open_requests.toLocaleString()} overdue open`,
      threshold: ">= 60% SLA, pressure < 55",
    }));

  return (
    <div className="space-y-8">
      <StoryHeader
        chapter="Executive overview"
        headline={headline}
        context={`Observed window ${kpi.window_start} to ${kpi.window_end}. Top 5 problem categories generate ${top5Share.toFixed(1)}% of total volume; closed-cohort metrics are kept separate from current backlog snapshots.`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total service requests"
          value={kpi.total_requests.toLocaleString()}
          anchor={`Avg ${avgDaily.toLocaleString()} req/day across ${data.demand_daily.length} days`}
          status="neutral"
          statusLabel="Observed window"
        />
        <KpiCard
          label="Cohort closure rate"
          value={`${kpi.cohort_closure_rate_pct.toFixed(1)}%`}
          anchor={`${kpi.closed_requests.toLocaleString()} closed | median ${kpi.median_resolution_hours.toFixed(1)}h`}
          status={kpi.cohort_closure_rate_pct >= 85 ? "good" : "warn"}
          statusLabel={kpi.cohort_closure_rate_pct >= 85 ? "Above 85% norm" : "Below 85% norm"}
        />
        <KpiCard
          label="Open backlog at snapshot"
          value={kpi.open_backlog.toLocaleString()}
          anchor={`${kpi.open_overdue_rate_pct.toFixed(1)}% of mapped open exceed SLA`}
          status={kpi.open_overdue_rate_pct >= 20 ? "alert" : "warn"}
          statusLabel="Snapshot queue"
        />
        <KpiCard
          label="Closed SLA compliance"
          value={`${kpi.closed_sla_compliance_pct.toFixed(1)}%`}
          anchor={`On ${kpi.sla_coverage_pct.toFixed(1)}% official SLA coverage`}
          status={kpi.closed_sla_compliance_pct >= 80 ? "good" : "warn"}
          statusLabel={kpi.closed_sla_compliance_pct >= 80 ? "Above 80% line" : "Needs review"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-8"
          title="Open backlog climbed as daily inflow outpaced closures"
          question="Question: Is backlog growing from higher demand or slower closure throughput?"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={data.backlog_city_daily}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#EEF2F6" />
                <XAxis
                  dataKey="snapshot_date"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }}
                  formatter={(value: unknown, name: string) => [
                    Number(value).toLocaleString(),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <ReferenceLine
                  y={avgDaily}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={{
                    value: `Avg daily inflow (${avgDaily.toLocaleString()})`,
                    position: "insideTopRight",
                    fontSize: 11,
                    fill: "#64748B",
                  }}
                />
                <Bar
                  dataKey="inflow_new"
                  name="Daily inflow (new)"
                  fill="#CBD5E1"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="outflow_closed"
                  name="Daily outflow (closed)"
                  fill="#94A3B8"
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="Reconstructed open backlog"
                  stroke="#B91C1C"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#B91C1C" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-4"
          title={`Top 5 categories generate ${top5Share.toFixed(1)}% of citywide demand`}
          question="Ranked by share of reported 311 requests"
        >
          <div className="space-y-3.5">
            {data.problem_pareto.slice(0, 7).map((item) => (
              <div key={item.problem} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0F172A] truncate">{item.problem}</span>
                  <span className="text-[#475569] tabular-nums shrink-0">
                    {item.total_requests.toLocaleString()} ({item.request_share_pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] rounded-full"
                    style={{ width: `${Math.min(100, item.request_share_pct * 4.5)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 pt-3 border-t border-[#F1F5F9] text-xs text-[#64748B] tabular-nums">
            Citywide closed P90 resolution is {kpi.p90_resolution_hours.toFixed(0)}h vs{" "}
            {kpi.median_resolution_hours.toFixed(1)}h median (long right tail).
          </p>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Agency workload and resolution exceptions"
        question={`Click column headers to sort; click any agency row to drill into Backlog & SLA (citywide median: ${kpi.median_resolution_hours.toFixed(1)}h)`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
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
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 pl-3 font-medium text-right">SLA coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {sortedAgencies.map((ag) => (
                <tr
                  key={ag.agency_code}
                  onClick={() => onDrillAgency(ag.agency_code)}
                  className="hover:bg-[#F8FAFC] cursor-pointer"
                  title={`Inspect ${ag.agency_code} in Backlog & SLA`}
                >
                  <td className="py-2.5 pr-4 font-medium text-[#1D4ED8] hover:underline">
                    {ag.agency_code}
                    <span className="block text-xs font-normal text-[#64748B] no-underline truncate max-w-xs">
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
                            ? "text-[#B91C1C]"
                            : ag.closed_sla_compliance_pct >= 85
                              ? "text-[#047857]"
                              : "text-[#0F172A]"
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
        title="Automated operational watchlist"
        subtitle="Dynamically flagged agencies breaching citywide SLA (< 60%), overdue (>= 25%), or pressure (>= 55) thresholds"
        flags={exceptionFlags}
      />
    </div>
  );
}
