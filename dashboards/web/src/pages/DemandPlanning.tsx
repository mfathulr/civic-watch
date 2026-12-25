import { useMemo } from "react";
import {
  Area,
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

export function DemandPlanning({ data }: { data: DashboardBundle }) {
  const combinedForecast = useMemo(() => {
    const hist = data.forecast_history.slice(-60).map((h) => ({
      date: h.request_date,
      historical: h.total_requests,
      point_forecast: null as number | null,
      pi95_range: null as [number, number] | null,
    }));
    const fc = data.forecast_90d.map((f) => ({
      date: f.forecast_date,
      historical: null as number | null,
      point_forecast: Math.round(f.point_forecast),
      pi95_range: [Math.round(f.pi95_lower), Math.round(f.pi95_upper)] as [number, number],
    }));
    return [...hist, ...fc];
  }, [data.forecast_90d, data.forecast_history]);

  const cutoffDate = data.forecast_history[data.forecast_history.length - 1]?.request_date;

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

  const bestModel = data.forecast_backtest[0];
  const naiveModel = data.forecast_backtest.find((m) => m.model === "seasonal_naive_7d");
  const wapeGain =
    bestModel && naiveModel ? naiveModel.mean_wape_pct - bestModel.mean_wape_pct : null;
  const first30k = Math.round((bandTotals[0]?.total ?? 0) / 1000);
  const avgDailyForecast = Math.round(
    data.forecast_90d.reduce((s, r) => s + r.point_forecast, 0) /
      Math.max(data.forecast_90d.length, 1)
  );

  const forecastWatchFlags: WatchlistFlag[] = useMemo(() => {
    const flags: WatchlistFlag[] = [];
    if (bestModel && bestModel.mean_wape_pct > 7.0) {
      flags.push({
        entity: bestModel.model,
        severity: "Watch",
        metricLabel: "Backtest WAPE drift",
        observed: `${bestModel.mean_wape_pct.toFixed(2)}% WAPE`,
        threshold: "<= 7.0% WAPE",
      });
    }
    if (data.forecast_90d.length > 0) {
      const peakDay = data.forecast_90d.reduce(
        (max, cur) => (cur.pi95_upper > max.pi95_upper ? cur : max),
        data.forecast_90d[0]
      );
      flags.push({
        entity: `Peak 95% upper bound (${peakDay.forecast_date})`,
        severity: "Watch",
        metricLabel: "90-day stress-test ceiling",
        observed: `${Math.round(peakDay.pi95_upper).toLocaleString()} req/day (point ${Math.round(peakDay.point_forecast).toLocaleString()})`,
        threshold: "Upper 95% PI monitoring band",
      });
    }
    return flags;
  }, [bestModel, data.forecast_90d]);

  return (
    <div className="space-y-8">
      <StoryHeader
        chapter="Demand forecasting and readiness planning"
        headline={`${bestModel?.model ?? "Holt-Winters"} beats baselines at ${bestModel?.mean_wape_pct.toFixed(1) ?? "N/A"}% WAPE, projecting ~${first30k}k requests in the next 30 days`}
        context="Trained on 24 months of continuous NYC 311 daily volume and validated with 4-fold rolling-origin backtesting. Volume forecasts do not equal staffing headcount."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Backtest WAPE (selected)"
          value={`${bestModel?.mean_wape_pct.toFixed(2) ?? "N/A"}%`}
          anchor={
            wapeGain !== null && naiveModel
              ? `vs ${naiveModel.mean_wape_pct.toFixed(2)}% Seasonal Naive (-${wapeGain.toFixed(2)} pp)`
              : "4-fold out-of-sample WAPE"
          }
          status="good"
          statusLabel="4-fold validated"
        />
        {bandTotals.map((b) => (
          <KpiCard
            key={b.band}
            label={`Projected volume (${b.band})`}
            value={Math.round(b.total).toLocaleString()}
            anchor={`95% PI: ${Math.round(b.lower).toLocaleString()} to ${Math.round(b.upper).toLocaleString()}`}
            status="neutral"
            statusLabel="30-day block"
          />
        ))}
      </div>

      <SectionPanel
        title={`Citywide daily volume is projected near ${avgDailyForecast.toLocaleString()} requests/day with 95% uncertainty band`}
        question="Question: What baseline volume and 95% upper surge scenario should agencies prepare for over the next 90 days?"
      >
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={combinedForecast}
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#EEF2F6" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#64748B" }}
                minTickGap={26}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }}
                formatter={(value: unknown, name: string) => {
                  if (Array.isArray(value)) {
                    return [
                      `${Number(value[0]).toLocaleString()} to ${Number(value[1]).toLocaleString()}`,
                      name,
                    ];
                  }
                  return [value !== null ? Number(value).toLocaleString() : "N/A", name];
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              {cutoffDate && (
                <ReferenceLine
                  x={cutoffDate}
                  stroke="#64748B"
                  strokeDasharray="4 4"
                  label={{
                    value: "Forecast origin",
                    position: "insideTopLeft",
                    fontSize: 11,
                    fill: "#475569",
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="pi95_range"
                name="95% prediction interval"
                stroke="none"
                fill="#1D4ED8"
                fillOpacity={0.14}
              />
              <Line
                type="monotone"
                dataKey="historical"
                name="Historical (last 60d)"
                stroke="#0F2537"
                strokeWidth={1.8}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="point_forecast"
                name="Holt-Winters forecast"
                stroke="#1D4ED8"
                strokeWidth={2.4}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </SectionPanel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel
          className="lg:col-span-7"
          title="Rolling-origin backtest proves Holt-Winters outperforms both baselines"
          question="4 expanding folds x 30-day out-of-sample test horizon (zero leakage)"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Model</th>
                  <th className="py-2.5 px-3 font-medium text-right">Folds</th>
                  <th className="py-2.5 px-3 font-medium text-right">Mean MAE</th>
                  <th className="py-2.5 px-3 font-medium text-right">Mean RMSE</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Mean WAPE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
                {data.forecast_backtest.map((m, idx) => (
                  <tr key={m.model} className={idx === 0 ? "bg-[#EFF6FF] font-medium" : ""}>
                    <td className="py-3 pr-4 text-[#0F172A]">
                      {m.model}
                      {idx === 0 && (
                        <span className="ml-2 text-xs text-[#1D4ED8] font-medium">Selected</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">{m.folds}</td>
                    <td className="py-3 px-3 text-right">{Math.round(m.mean_mae).toLocaleString()}</td>
                    <td className="py-3 px-3 text-right">{Math.round(m.mean_rmse).toLocaleString()}</td>
                    <td className="py-3 pl-3 text-right">{m.mean_wape_pct.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-5"
          title="Top 8 demand drivers by cumulative Pareto share"
          question="Single-axis ranked bars with exact cumulative share labels (no dual-axis distortion)"
        >
          <div className="space-y-3">
            {data.problem_pareto.slice(0, 8).map((p) => (
              <div key={p.problem} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0F172A] truncate">{p.problem}</span>
                  <span className="text-[#475569] tabular-nums shrink-0">
                    {p.total_requests.toLocaleString()} | cum {p.cumulative_share_pct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] rounded-full"
                    style={{ width: `${Math.min(100, p.request_share_pct * 5)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionPanel>
      </div>

      <ExceptionWatchlist
        title="Forecast model and surge-band monitor"
        subtitle="Automatically flags WAPE drift (> 7.0%) and highlights peak 95% prediction interval ceiling across the 90-day horizon"
        flags={forecastWatchFlags}
      />
    </div>
  );
}
