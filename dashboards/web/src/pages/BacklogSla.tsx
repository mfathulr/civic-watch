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
import { SectionPanel } from "../components/SectionPanel";
import { StoryHeader } from "../components/StoryHeader";
import type { DashboardBundle } from "../types";

export function BacklogSla({
  data,
  selectedAgency,
  onSelectAgency,
}: {
  data: DashboardBundle;
  selectedAgency: string;
  onSelectAgency: (agencyCode: string) => void;
}) {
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
            row.sla_coverage_pct < 50 ? "Low official SLA coverage" : "Low closed SLA compliance",
          observed:
            row.sla_coverage_pct < 50
              ? `${row.sla_coverage_pct.toFixed(1)}% coverage (${row.total_requests.toLocaleString()} req)`
              : `${row.closed_sla_compliance_pct?.toFixed(1)}% closed SLA (breach median ${row.median_breach_hours_when_breached?.toFixed(1) ?? "N/A"}h)`,
          threshold: ">= 50% coverage, >= 60% SLA",
        })),
    [filteredSla]
  );

  return (
    <div className="space-y-8">
      <StoryHeader
        chapter="Backlog and SLA governance"
        headline={`${(unmappedItem?.pct_share ?? 0).toFixed(1)}% of requests lack an official SLA, while ${kpi.open_overdue_rate_pct.toFixed(1)}% of mapped open backlog is overdue`}
        context="Closed SLA compliance and open overdue rates are reported separately. Requests without an official March 2024 SLA rule are explicitly labeled UNMAPPED rather than pass or fail."
        rightControl={
          <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
            Agency
            <select
              value={selectedAgency}
              onChange={(e) => onSelectAgency(e.target.value)}
              className="border border-[#CBD5E1] rounded-lg px-3 py-1.5 text-xs bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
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
          anchor={`${(mappedItem?.row_count ?? 0).toLocaleString()} requests mapped 1:1`}
          status="good"
          statusLabel="Verified rules"
        />
        <KpiCard
          label="Unmapped taxonomy gap"
          value={`${(unmappedItem?.pct_share ?? 0).toFixed(1)}%`}
          anchor={`${(unmappedItem?.row_count ?? 0).toLocaleString()} requests (SLA table last updated Mar 2024)`}
          status="warn"
          statusLabel="Excluded from score"
        />
        <KpiCard
          label="Closed SLA compliance"
          value={`${kpi.closed_sla_compliance_pct.toFixed(1)}%`}
          anchor="Among eligible mapped closed requests only"
          status={kpi.closed_sla_compliance_pct >= 80 ? "good" : "warn"}
          statusLabel="Closed cohort"
        />
        <KpiCard
          label="Open overdue rate"
          value={`${kpi.open_overdue_rate_pct.toFixed(1)}%`}
          anchor="Mapped open requests past official SLA hours"
          status={kpi.open_overdue_rate_pct >= 20 ? "alert" : "warn"}
          statusLabel="Open queue"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-7"
          title={`Open queue vs overdue backlog trend (${selectedAgency})`}
          question="Question: How fast is overdue backlog accumulating relative to total open requests?"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={backlogSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EEF2F6" />
                <XAxis
                  dataKey="snapshot_date"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="Total open backlog"
                  stroke="#0F2537"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="overdue_open"
                  name="Overdue open (mapped SLA)"
                  stroke="#B91C1C"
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
              ? `Most open requests sit in the ${dominantAging.aging_bucket} aging band`
              : "Current open backlog by aging bucket"
          }
          question="Analytical age bands at snapshot cutoff (not official SLA thresholds)"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.aging_buckets} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EEF2F6" />
                <XAxis
                  dataKey="aging_bucket"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="open_requests" name="Open requests" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="overdue_open" name="Overdue open" fill="#B91C1C" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Agency-problem SLA coverage, compliance, and breach duration"
        question="Review SLA coverage alongside closed compliance and open overdue rates"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
                <th className="py-2.5 pr-4 font-medium">Agency</th>
                <th className="py-2.5 px-3 font-medium">Problem</th>
                <th className="py-2.5 px-3 font-medium text-right">Total</th>
                <th className="py-2.5 px-3 font-medium text-right">Coverage</th>
                <th className="py-2.5 px-3 font-medium text-right">Closed SLA</th>
                <th className="py-2.5 px-3 font-medium text-right">Median breach (h)</th>
                <th className="py-2.5 pl-3 font-medium text-right">Open overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredSla.map((row) => (
                <tr key={`${row.agency_code}-${row.problem}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{row.agency_code}</td>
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
        title={`SLA & coverage exception watchlist (${selectedAgency})`}
        subtitle="Auto-flagged high-volume agency-problem queues below 60% closed SLA compliance or 50% SLA coverage"
        flags={slaWatchFlags}
      />
    </div>
  );
}
