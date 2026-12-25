import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { KpiCard } from "../components/KpiCard";
import { SectionPanel } from "../components/SectionPanel";
import type { DashboardBundle } from "../types";

export function ExecutiveOverview({ data }: { data: DashboardBundle }) {
  const kpi = data.executive_kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Service Requests"
          value={kpi.total_requests.toLocaleString()}
          subtitle={`Window: ${kpi.window_start} to ${kpi.window_end}`}
        />
        <KpiCard
          label="Cohort Closure Rate"
          value={`${kpi.cohort_closure_rate_pct}%`}
          subtitle={`${kpi.closed_requests.toLocaleString()} closed requests`}
          tone="good"
        />
        <KpiCard
          label="Current Open Backlog (Snapshot)"
          value={kpi.open_backlog.toLocaleString()}
          subtitle={`Open overdue rate: ${kpi.open_overdue_rate_pct}%`}
          tone="warn"
        />
        <KpiCard
          label="Closed SLA Compliance"
          value={`${kpi.closed_sla_compliance_pct}%`}
          subtitle={`Official SLA coverage: ${kpi.sla_coverage_pct}%`}
          tone="default"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionPanel
          title="Daily Service Request Volume vs Rolling 7-Day Average"
          description="Incoming 311 demand by creation date across all agencies."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.demand_daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="created_date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="new_requests" name="New Requests" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="rolling_7d_avg_requests"
                  name="Rolling 7D Avg"
                  stroke="#B91C1C"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>

        <SectionPanel
          title="Reconstructed Historical Open Backlog vs Daily Inflow/Outflow"
          description="End-of-day open backlog reconstructed from created/closed timestamps (never current status)."
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.backlog_city_daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="snapshot_date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="inflow_new" name="Daily Inflow" fill="#93C5FD" />
                <Bar dataKey="outflow_closed" name="Daily Outflow" fill="#6EE7B7" />
                <Line
                  type="monotone"
                  dataKey="open_backlog"
                  name="Open Backlog (EOD)"
                  stroke="#B91C1C"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Agency Operations Overview"
        description={`Median resolution: ${kpi.median_resolution_hours}h | P90 resolution: ${kpi.p90_resolution_hours}h (valid closed requests).`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#DDE3EA] text-left text-xs text-[#475569]">
                <th className="py-2 pr-3 font-semibold">Agency</th>
                <th className="py-2 px-3 font-semibold text-right">Requests</th>
                <th className="py-2 px-3 font-semibold text-right">Share</th>
                <th className="py-2 px-3 font-semibold text-right">Closure Rate</th>
                <th className="py-2 px-3 font-semibold text-right">Median (h)</th>
                <th className="py-2 px-3 font-semibold text-right">P90 (h)</th>
                <th className="py-2 px-3 font-semibold text-right">SLA Coverage</th>
                <th className="py-2 pl-3 font-semibold text-right">Closed SLA %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {data.agency_performance.slice(0, 10).map((ag) => (
                <tr key={ag.agency_code} className="hover:bg-[#F8FAFC]">
                  <td className="py-2 pr-3 font-medium text-[#0F172A]">
                    {ag.agency_code}
                    <span className="block text-xs font-normal text-[#64748B] truncate max-w-xs">
                      {ag.agency_name}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right">{ag.total_requests.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{ag.workload_share_pct}%</td>
                  <td className="py-2 px-3 text-right">{ag.cohort_closure_rate_pct}%</td>
                  <td className="py-2 px-3 text-right">{ag.median_resolution_hours ?? "N/A"}</td>
                  <td className="py-2 px-3 text-right">{ag.p90_resolution_hours ?? "N/A"}</td>
                  <td className="py-2 px-3 text-right">{ag.sla_coverage_pct}%</td>
                  <td className="py-2 pl-3 text-right font-medium">
                    {ag.closed_sla_compliance_pct !== null ? `${ag.closed_sla_compliance_pct}%` : "N/A"}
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
