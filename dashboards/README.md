# Civic Watch Executive Operations Web Dashboard

**Live Production URL:** https://civic-watch.pages.dev

Static 5-page **React + Vite + Tailwind + Recharts + Leaflet** web application (`dashboards/web/`) consuming curated JSON exports generated directly from DuckDB analytical marts (`scripts/export_dashboard_data.py`).

## Pages

1. **Executive Overview:** Closed-cohort KPIs separated from current backlog snapshot, daily demand vs rolling 7-day average, timestamp-reconstructed historical backlog inflow/outflow, and agency operations table.
2. **Agency Performance:** Agency group filter, case-mix-adjusted Observed-to-Expected (O/E) resolution ratio, right-censored Kaplan-Meier survival curves (0-168h), and descriptive Workload Pressure Prioritization Index.
3. **Backlog & SLA:** Agency filter, explicit `MAPPED` / `UNMAPPED` / `NOT_MANAGED` coverage cards, historical open backlog vs overdue trend, aging bucket distribution, and separated closed SLA compliance vs open overdue rates.
4. **Geographic Intel:** Borough filter, borough demand vs median resolution chart, ZIP code hotspot quadrant scatter plot (Demand Z-Score vs Resolution Z-Score), and top recurring ZIP-problem clusters.
5. **Demand & Planning:** 30/60/90-day projected demand cards, 90-day Holt-Winters forecast chart with 95% prediction interval, 4-fold rolling-origin backtest comparison table, and Top 10 Pareto problem concentration.

## Local Development & Deployment

```bash
# 1. Refresh curated JSON bundle from DuckDB marts
python scripts/export_dashboard_data.py

# 2. Run locally
cd dashboards/web
npm install
npm run dev

# 3. Build static production bundle (ready for Vercel, Cloudflare Pages, or GitHub Pages)
npm run build
```
