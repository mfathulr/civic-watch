import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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

export function BacklogSla({
  data,
  isDark,
  selectedAgency,
  onSelectAgency,
}: {
  data: DashboardBundle;
  isDark: boolean;
  selectedAgency: string;
  onSelectAgency: (agencyCode: string) => void;
}) {
  const ct = getChartTheme(isDark);

  const agencies = useMemo(
    () => ["ALL", ...data.agency_performance.map((a) => a.agency_code)],
    [data.agency_performance]
  );

  const backlogSeries = useMemo(() => {
    if (selectedAgency === "ALL") {
      return data.backlog_city_daily.map((d) => ({
        snapshot_date: d.snapshot_date,
        open_backlog: d.open_backlog,
        overdue_open: d.overdue_open,
      }));
    }
    return data.backlog_agency_daily
      .filter((d) => d.agency_code === selectedAgency)
      .map((d) => ({
        snapshot_date: d.snapshot_date,
        open_backlog: d.open_backlog_count,
        overdue_open: d.overdue_open_count,
      }));
  }, [data.backlog_agency_daily, data.backlog_city_daily, selectedAgency]);

  const filteredSla = useMemo(() => {
    const base =
      selectedAgency === "ALL"
        ? data.sla_performance
        : data.sla_performance.filter((s) => s.agency_code === selectedAgency);
    return base.slice(0, 18);
  }, [data.sla_performance, selectedAgency]);

  const mappedItem = data.sla_coverage_breakdown.find((x) => x.sla_mapping_status === "MAPPED");
  const unmappedItem = data.sla_coverage_breakdown.find((x) => x.sla_mapping_status === "UNMAPPED");
  const dominantAging = data.aging_buckets[0];
  const kpi = data.executive_kpis;

  const slaWatchFlags: WatchlistFlag[] = useMemo(
    () =>
      filteredSla
        .filter(
          (row) =>
            (row.closed_sla_compliance_pct !== null &&
              row.closed_sla_compliance_pct < 60 &&
              row.eligible_closed_requests >= 100) ||
            (row.sla_coverage_pct < 50 && row.total_requests >= 500)
        )
        .slice(0, 6)
        .map((row) => ({
          entity: `${row.agency_code} | ${row.problem}`,
          severity:
            row.closed_sla_compliance_pct !== null && row.closed_sla_compliance_pct < 50
              ? "Critical"
              : "Watch",
          metricLabel:
            row.sla_coverage_pct < 50 ? "Low SLA coverage" : "Low closed SLA attainment",
          observed:
            row.sla_coverage_pct < 50
              ? `${row.sla_coverage_pct.toFixed(1)}% covered (${row.total_requests.toLocaleString()} requests)`
              : `${row.closed_sla_compliance_pct?.toFixed(1)}% closed SLA (median breach ${row.median_breach_hours_when_breached?.toFixed(1) ?? "N/A"}h)`,
          threshold: ">= 50% coverage, >= 60% SLA",
        })),
    [filteredSla]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Backlog & SLA governance"
        meta="Historical open backlog reconstructed by date | Closed SLA attainment reported separately from active overdue rates"
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--cw-ink-secondary)]">
            Agency
            <select
              value={selectedAgency}
              onChange={(e) => onSelectAgency(e.target.value)}
              className="border border-[var(--cw-border)] rounded-lg px-3 py-1.5 text-xs bg-[var(--cw-surface)] text-[var(--cw-ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cw-accent)]"
            >
              {agencies.map((ag) => (
                <option key={ag} value={ag}>
                  {ag}
                </option>
              ))}
            </select>
          </label>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Official SLA coverage"
          value={`${(mappedItem?.pct_share ?? 0).toFixed(1)}%`}
          anchor={`${(mappedItem?.row_count ?? 0).toLocaleString()} requests matched to published SLA`}
          status="good"
          statusLabel="Verified rules"
        />
        <KpiCard
          label="Unmapped service categories"
          value={`${(unmappedItem?.pct_share ?? 0).toFixed(1)}%`}
          anchor={`${(unmappedItem?.row_count ?? 0).toLocaleString()} requests without published SLA`}
          status="warn"
          statusLabel="Excluded from score"
        />
        <KpiCard
          label="Closed SLA attainment"
          value={`${kpi.closed_sla_compliance_pct.toFixed(1)}%`}
          anchor="Evaluated on SLA-covered closed requests only"
          status={kpi.closed_sla_compliance_pct >= 80 ? "good" : "warn"}
          statusLabel="Closed cohort"
        />
        <KpiCard
          label="Open overdue rate"
          value={`${kpi.open_overdue_rate_pct.toFixed(1)}%`}
          anchor="SLA-covered open requests past target window"
          status={kpi.open_overdue_rate_pct >= 20 ? "alert" : "warn"}
          statusLabel="Active queue"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-7"
          title={`Open queue vs overdue backlog trend (${selectedAgency})`}
          question="Tracks daily accumulation of total open requests alongside SLA-overdue open cases"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={backlogSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: ct.tick }} />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="Total open backlog"
                  stroke={ct.primary}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="overdue_open"
                  name="Overdue open (SLA-covered)"
                  stroke={ct.alert}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-5"
          title={
            dominantAging
              ? `Largest open queue concentration sits in ${dominantAging.aging_bucket}`
              : "Active open backlog by age band"
          }
          question="Elapsed age bands at reporting cutoff (analytical grouping, not official SLA tiers)"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.aging_buckets} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={ct.grid} />
                <XAxis
                  dataKey="aging_bucket"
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
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: ct.tick }} />
                <Bar dataKey="open_requests" name="Open requests" fill={ct.barNeutral} radius={[3, 3, 0, 0]} />
                <Bar dataKey="overdue_open" name="Overdue open" fill={ct.alert} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Service-level coverage, attainment, and breach duration"
        question="Always review SLA coverage alongside closed attainment and active overdue rates"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--cw-border)] text-left text-xs text-[var(--cw-ink-muted)]">
                <th className="py-2.5 pr-4 font-medium">Agency</th>
                <th className="py-2.5 px-3 font-medium">Service category</th>
                <th className="py-2.5 px-3 font-medium text-right">Requests</th>
                <th className="py-2.5 px-3 font-medium text-right">Coverage</th>
                <th className="py-2.5 px-3 font-medium text-right">Closed SLA</th>
                <th className="py-2.5 px-3 font-medium text-right">Median breach (h)</th>
                <th className="py-2.5 pl-3 font-medium text-right">Open overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cw-row-border)] tabular-nums">
              {filteredSla.map((row) => (
                <tr key={`${row.agency_code}-${row.problem}`} className="hover:bg-[var(--cw-surface-alt)]">
                  <td className="py-2.5 pr-4 font-medium text-[var(--cw-ink-primary)]">
                    {row.agency_code}
                  </td>
                  <td className="py-2.5 px-3">{row.problem}</td>
                  <td className="py-2.5 px-3 text-right">{row.total_requests.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">{row.sla_coverage_pct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 text-right font-medium">
                    {row.closed_sla_compliance_pct !== null
                      ? `${row.closed_sla_compliance_pct.toFixed(1)}%`
                      : "N/A"}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {row.median_breach_hours_when_breached !== null
                      ? row.median_breach_hours_when_breached.toFixed(1)
                      : "N/A"}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {row.open_overdue_rate_pct !== null
                      ? `${row.open_overdue_rate_pct.toFixed(1)}%`
                      : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      <ExceptionWatchlist
        title={`SLA and coverage watchlist (${selectedAgency})`}
        subtitle="High-volume service queues below 60% closed SLA attainment or 50% published SLA coverage"
        flags={slaWatchFlags}
      />
    </div>
  );
}
