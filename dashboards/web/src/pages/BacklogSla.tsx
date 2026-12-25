import { useMemo, useState } from "react";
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
import { KpiCard } from "../components/KpiCard";
import { SectionPanel } from "../components/SectionPanel";
import type { DashboardBundle } from "../types";

export function BacklogSla({ data }: { data: DashboardBundle }) {
  const [selectedAgency, setSelectedAgency] = useState<string>("ALL");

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
    return base.slice(0, 20);
  }, [data.sla_performance, selectedAgency]);

  const mappedItem = data.sla_coverage_breakdown.find((x) => x.sla_mapping_status === "MAPPED");
  const unmappedItem = data.sla_coverage_breakdown.find((x) => x.sla_mapping_status === "UNMAPPED");
  const notManagedItem = data.sla_coverage_breakdown.find(
    (x) => x.sla_mapping_status === "NOT_MANAGED"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DDE3EA] rounded-md px-4 py-3">
        <p className="text-xs text-[#475569]">
          Closed SLA compliance and open overdue rates are strictly separated; UNMAPPED requests are never scored as pass or fail.
        </p>
        <label className="flex items-center gap-2 text-xs font-medium text-[#334155]">
          Filter Agency:
          <select
            value={selectedAgency}
            onChange={(e) => setSelectedAgency(e.target.value)}
            className="border border-[#CBD5E1] rounded px-2.5 py-1 text-xs bg-white text-[#0F172A]"
          >
            {agencies.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Official SLA Mapped"
          value={`${mappedItem?.pct_share ?? 0}%`}
          subtitle={`${(mappedItem?.row_count ?? 0).toLocaleString()} requests`}
          tone="good"
        />
        <KpiCard
          label="Official SLA Unmapped"
          value={`${unmappedItem?.pct_share ?? 0}%`}
          subtitle={`${(unmappedItem?.row_count ?? 0).toLocaleString()} requests (taxonomy gap)`}
          tone="warn"
        />
        <KpiCard
          label="SLA Not Managed by 311"
          value={`${notManagedItem?.pct_share ?? 0}%`}
          subtitle={`${(notManagedItem?.row_count ?? 0).toLocaleString()} requests`}
          tone="default"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionPanel
          title={`Historical Open Backlog & Overdue Trend (${selectedAgency})`}
          description="Daily end-of-day open count reconstructed from lifecycle timestamps."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={backlogSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="snapshot_date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="Open Backlog"
                  stroke="#0F2744"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="overdue_open"
                  name="Overdue Open (Mapped SLA)"
                  stroke="#B91C1C"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          title="Current Open Backlog by Aging Bucket"
          description="Analytical elapsed-age bands at snapshot cutoff (not official SLA thresholds)."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.aging_buckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="aging_bucket" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="open_requests" name="Open Requests" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
                <Bar dataKey="overdue_open" name="Overdue Open" fill="#B91C1C" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="SLA Coverage, Closed Compliance & Open Overdue Breakdown"
        description="Top agency-problem pairs by volume. Official SLA reference last updated March 2024."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#DDE3EA] text-left text-xs text-[#475569]">
                <th className="py-2 pr-3 font-semibold">Agency</th>
                <th className="py-2 px-3 font-semibold">Problem</th>
                <th className="py-2 px-3 font-semibold text-right">Total</th>
                <th className="py-2 px-3 font-semibold text-right">SLA Coverage</th>
                <th className="py-2 px-3 font-semibold text-right">Closed SLA %</th>
                <th className="py-2 px-3 font-semibold text-right">Median Breach (h)</th>
                <th className="py-2 pl-3 font-semibold text-right">Open Overdue %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {filteredSla.map((row) => (
                <tr key={`${row.agency_code}-${row.problem}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-2 pr-3 font-medium text-[#0F172A]">{row.agency_code}</td>
                  <td className="py-2 px-3">{row.problem}</td>
                  <td className="py-2 px-3 text-right">{row.total_requests.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{row.sla_coverage_pct}%</td>
                  <td className="py-2 px-3 text-right font-medium">
                    {row.closed_sla_compliance_pct !== null ? `${row.closed_sla_compliance_pct}%` : "N/A"}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {row.median_breach_hours_when_breached ?? "N/A"}
                  </td>
                  <td className="py-2 pl-3 text-right">
                    {row.open_overdue_rate_pct !== null ? `${row.open_overdue_rate_pct}%` : "N/A"}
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
