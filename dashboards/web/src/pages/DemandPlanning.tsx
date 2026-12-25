import { useMemo } from "react";
import {
  Area,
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

export function DemandPlanning({ data }: { data: DashboardBundle }) {
  const combinedForecast = useMemo(() => {
    const hist = data.forecast_history.slice(-60).map((h) => ({
      date: h.request_date,
      historical: h.total_requests,
      point_forecast: null as number | null,
      pi95_lower: null as number | null,
      pi95_upper: null as number | null,
    }));
    const fc = data.forecast_90d.map((f) => ({
      date: f.forecast_date,
      historical: null as number | null,
      point_forecast: f.point_forecast,
      pi95_lower: f.pi95_lower,
      pi95_upper: f.pi95_upper,
    }));
    return [...hist, ...fc];
  }, [data.forecast_90d, data.forecast_history]);

  const bandTotals = useMemo(() => {
    const map = new Map<string, { total: number; lower: number; upper: number }>();
    for (const row of data.forecast_90d) {
      const prev = map.get(row.horizon_band) ?? { total: 0, lower: 0, upper: 0 };
      prev.total += row.point_forecast;
      prev.lower += row.pi95_lower;
      prev.upper += row.pi95_upper;
      map.set(row.horizon_band, prev);
    }
    return ["1-30d", "31-60d", "61-90d"].map((band) => ({
      band,
      ...(map.get(band) ?? { total: 0, lower: 0, upper: 0 }),
    }));
  }, [data.forecast_90d]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DDE3EA] rounded-md px-4 py-3 text-xs text-[#475569]">
        Planning caveat: Demand volume forecasts project incoming citizen requests, not staffing headcount requirements (labor/shift capacity data is outside scope).
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {bandTotals.map((b) => (
          <KpiCard
            key={b.band}
            label={`Projected Demand (${b.band})`}
            value={Math.round(b.total).toLocaleString()}
            subtitle={`95% PI: ${Math.round(b.lower).toLocaleString()} to ${Math.round(b.upper).toLocaleString()}`}
          />
        ))}
      </div>

      <SectionPanel
        title="90-Day Citywide Demand Forecast with 95% Prediction Interval"
        description="Holt-Winters additive damped-trend + weekly seasonal model trained on 720 days of NYC 311 daily volume."
      >
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedForecast}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="pi95_upper"
                name="95% PI Upper"
                stroke="none"
                fill="#DBEAFE"
                fillOpacity={0.7}
              />
              <Area
                type="monotone"
                dataKey="pi95_lower"
                name="95% PI Lower"
                stroke="none"
                fill="#FFFFFF"
                fillOpacity={1}
              />
              <Line
                type="monotone"
                dataKey="historical"
                name="Historical (Last 60d)"
                stroke="#0F172A"
                strokeWidth={1.8}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="point_forecast"
                name="Holt-Winters Forecast"
                stroke="#1D4ED8"
                strokeWidth={2.2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </SectionPanel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionPanel
          title="Rolling-Origin Backtest Comparison (4 Folds x 30-Day Horizon)"
          description="Evaluated on out-of-sample MAE, RMSE, and WAPE (avoiding MAPE instability)."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#DDE3EA] text-left text-xs text-[#475569]">
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 px-3 font-semibold text-right">Folds</th>
                  <th className="py-2 px-3 font-semibold text-right">Mean MAE</th>
                  <th className="py-2 px-3 font-semibold text-right">Mean RMSE</th>
                  <th className="py-2 pl-3 font-semibold text-right">Mean WAPE %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
                {data.forecast_backtest.map((m, idx) => (
                  <tr key={m.model} className={idx === 0 ? "bg-blue-50/50 font-medium" : ""}>
                    <td className="py-2.5 pr-3 text-[#0F172A]">
                      {m.model} {idx === 0 && <span className="ml-1 text-xs text-[#1D4ED8]">(Selected)</span>}
                    </td>
                    <td className="py-2.5 px-3 text-right">{m.folds}</td>
                    <td className="py-2.5 px-3 text-right">{m.mean_mae}</td>
                    <td className="py-2.5 px-3 text-right">{m.mean_rmse}</td>
                    <td className="py-2.5 pl-3 text-right">{m.mean_wape_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionPanel>

        <SectionPanel
          title="Top 10 Problem Categories (Pareto Concentration)"
          description="Request volume and cumulative share of total citywide demand."
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.problem_pareto.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="problem" tick={{ fontSize: 10 }} interval={0} angle={-22} textAnchor="end" height={60} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Bar yAxisId="left" dataKey="total_requests" name="Requests" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulative_share_pct"
                  name="Cumulative Share %"
                  stroke="#B45309"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>
    </div>
  );
}
