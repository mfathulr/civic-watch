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
import { PageHeader } from "../components/PageHeader";
import { SectionPanel } from "../components/SectionPanel";
import { getChartTheme } from "../theme";
import type { DashboardBundle } from "../types";

const MODEL_LABELS: Record<string, string> = {
  holt_winters_add_7d: "Exponential Smoothing (Weekly Seasonal)",
  seasonal_naive_7d: "Weekly Seasonal Baseline",
  moving_average_14d: "14-Day Moving Average Baseline",
};

export function DemandPlanning({
  data,
  isDark,
}: {
  data: DashboardBundle;
  isDark: boolean;
}) {
  const ct = getChartTheme(isDark);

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
  const avgDailyForecast = Math.round(
    data.forecast_90d.reduce((s, r) => s + r.point_forecast, 0) /
      Math.max(data.forecast_90d.length, 1)
  );

  const forecastWatchFlags: WatchlistFlag[] = useMemo(() => {
    const flags: WatchlistFlag[] = [];
    if (bestModel && bestModel.mean_wape_pct > 7.0) {
      flags.push({
        entity: MODEL_LABELS[bestModel.model] ?? bestModel.model,
        severity: "Watch",
        metricLabel: "Forecast error drift",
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
        entity: `Peak upper bound (${peakDay.forecast_date})`,
        severity: "Watch",
        metricLabel: "90-day surge planning ceiling",
        observed: `${Math.round(peakDay.pi95_upper).toLocaleString()} requests/day (baseline ${Math.round(peakDay.point_forecast).toLocaleString()})`,
        threshold: "95% prediction interval ceiling",
      });
    }
    return flags;
  }, [bestModel, data.forecast_90d]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Demand & planning"
        meta="24-month historical demand series | 90-day outlook validated via rolling-origin backtesting (volume projections do not represent staffing requirements)"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Validation error (WAPE)"
          value={`${bestModel?.mean_wape_pct.toFixed(2) ?? "N/A"}%`}
          anchor={
            wapeGain !== null && naiveModel
              ? `vs ${naiveModel.mean_wape_pct.toFixed(2)}% weekly baseline (-${wapeGain.toFixed(2)} pp)`
              : "4-fold out-of-sample error"
          }
          status="good"
          statusLabel="Backtest validated"
        />
        {bandTotals.map((b) => (
          <KpiCard
            key={b.band}
            label={`Projected volume (${b.band})`}
            value={Math.round(b.total).toLocaleString()}
            anchor={`95% range: ${Math.round(b.lower).toLocaleString()} to ${Math.round(b.upper).toLocaleString()}`}
            status="neutral"
            statusLabel="30-day outlook"
          />
        ))}
      </div>

      <SectionPanel
        title={`Citywide daily demand is projected near ${avgDailyForecast.toLocaleString()} requests/day over the next 90 days`}
        question="Shaded band represents the 95% prediction interval for operational surge planning"
      >
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={combinedForecast}
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke={ct.grid} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: ct.tick }}
                minTickGap={26}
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
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: ct.tick }} />
              {cutoffDate && (
                <ReferenceLine
                  x={cutoffDate}
                  stroke={ct.refLine}
                  strokeDasharray="4 4"
                  label={{
                    value: "Forecast start",
                    position: "insideTopLeft",
                    fontSize: 11,
                    fill: ct.tick,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="pi95_range"
                name="95% prediction interval"
                stroke="none"
                fill={ct.accent}
                fillOpacity={isDark ? 0.22 : 0.14}
              />
              <Line
                type="monotone"
                dataKey="historical"
                name="Observed daily demand (last 60d)"
                stroke={ct.primary}
                strokeWidth={1.8}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="point_forecast"
                name="Projected daily demand (90d)"
                stroke={ct.accent}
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
          title="Forecast accuracy comparison (rolling-origin validation)"
          question="Evaluated across 4 expanding 30-day out-of-sample test windows"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--cw-border)] text-left text-xs text-[var(--cw-ink-muted)]">
                  <th className="py-2.5 pr-4 font-medium">Forecasting approach</th>
                  <th className="py-2.5 px-3 font-medium text-right">Windows</th>
                  <th className="py-2.5 px-3 font-medium text-right">Mean MAE</th>
                  <th className="py-2.5 px-3 font-medium text-right">Mean RMSE</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Mean WAPE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cw-row-border)] tabular-nums">
                {data.forecast_backtest.map((m, idx) => (
                  <tr
                    key={m.model}
                    className={idx === 0 ? "bg-[var(--cw-accent-soft)] font-medium" : ""}
                  >
                    <td className="py-3 pr-4 text-[var(--cw-ink-primary)]">
                      {MODEL_LABELS[m.model] ?? m.model}
                      {idx === 0 && (
                        <span className="ml-2 text-xs text-[var(--cw-accent)] font-medium">
                          Selected
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">{m.folds}</td>
                    <td className="py-3 px-3 text-right">
                      {Math.round(m.mean_mae).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {Math.round(m.mean_rmse).toLocaleString()}
                    </td>
                    <td className="py-3 pl-3 text-right">{m.mean_wape_pct.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-5"
          title="Leading demand drivers by cumulative share"
          question="Top 8 service categories ranked by request volume and cumulative share of total demand"
        >
          <div className="space-y-3">
            {data.problem_pareto.slice(0, 8).map((p) => (
              <div key={p.problem} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--cw-ink-primary)] truncate">
                    {p.problem}
                  </span>
                  <span className="text-[var(--cw-ink-secondary)] tabular-nums shrink-0">
                    {p.total_requests.toLocaleString()} | cum {p.cumulative_share_pct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 bg-[var(--cw-surface-subtle)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--cw-accent)] rounded-full"
                    style={{ width: `${Math.min(100, p.request_share_pct * 5)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionPanel>
      </div>

      <ExceptionWatchlist
        title="Forecast monitoring and surge ceiling"
        subtitle="Monitors out-of-sample error drift (> 7.0% WAPE) and peak 95% upper bound across the 90-day horizon"
        flags={forecastWatchFlags}
      />
    </div>
  );
}
