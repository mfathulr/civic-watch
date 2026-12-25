# Executive Presentation Deck Outline (10 Slides) - Civic Watch (DA03)

Storyline mengikuti struktur **Situation -> Complication -> Resolution** untuk audiens City Operations Director, Agency Managers, dan Executive Leadership.

---

## Slide 1: Title & Executive Framing
- **Judul:** Civic Watch: NYC 311 Public Service Operations Intelligence
- **Subjudul:** Turning 23.5M+ Public Service Logs into Reproducible Operational Intelligence
- **Metadata:** Local-first DuckDB + Parquet + SQL + Python + React | Sources: `erm2-nwe9` & `cs9t-e3x8`
- **Disclaimer:** Independent analytical simulation using public NYC Open Data (not an official NYC government assessment).

## Slide 2: Executive Summary (The Headline Story)
- **Action Title:** HPD absorbs 32% of citywide demand with 108.5h true median resolution, driving most overdue backlog.
- **4 Core Takeaways:**
  1. **Demand concentration:** Top 5 problems drive **45.1%** of all requests (`98,295` canonical window).
  2. **Censoring bias exposed:** Naive closed-only medians understate DOT resolution time by **+96%** (`27.8h` -> `54.4h`) and HPD by **+21%** (`89.7h` -> `108.5h`).
  3. **Geographic strain:** Bronx median resolution (**22.6h**) is **4.5x slower** than Brooklyn (`5.0h`), with **30.7%** open overdue rate.
  4. **90-day outlook:** Holt-Winters (`6.18% WAPE` across 4-fold backtesting) projects **~300k requests per 30-day block**.

## Slide 3: Architecture & Methodological Rigor
- **Action Title:** Reproducible local-first pipeline eliminates common 311 analytical pitfalls.
- **Visual:** Architecture flow (`NYC 311 + SLA APIs` -> `Keyset Pagination + Parquet Snapshots` -> `DuckDB Star Schema` -> `SQL Marts + 9 Notebooks` -> `5-Page Web Dashboard`).
- **3 Differentiators:**
  1. Timestamp-based historical backlog reconstruction (`created <= t AND (closed IS NULL OR closed > t)`).
  2. Right-censored Kaplan-Meier survival analysis + Bonferroni Log-Rank tests.
  3. Case-mix-adjusted agency benchmarking (O/E ratio + HC3 log-linear OLS) & strict 1:1 SLA mapping (`descriptor_2` & `agency_name` drift resolved).

## Slide 4: Situation - Citywide Demand & Pareto Concentration
- **Action Title:** Five problem categories generate 45.1% of incoming 311 workload.
- **Visual:** Pareto horizontal bar chart (`Illegal Parking` 16.1%, `Heat/Hot Water` 11.7%, `Noise - Residential` 9.2%, `Blocked Driveway` 4.9%, `Unsanitary Condition` 3.1%).
- **Key Insight:** Operational leverage sits in a narrow set of high-volume categories, led by fast-turnaround NYPD queues (`1.3h`) vs multi-day HPD housing queues (`83.0h` - `210.9h`).

## Slide 5: Complication 1 - Right-Censored Survival & Censoring Bias
- **Action Title:** Closed-ticket averages hide open queues; 71.7% of HPD requests remain open past 72 hours.
- **Visual:** Kaplan-Meier survival curves (0-168h) for top 5 agencies + comparison callout table (`Naive Closed Median` vs `KM Right-Censored Median`).
- **Evidence:** HPD (`89.7h` -> `108.5h`, 28.1% censored), DOT (`27.8h` -> `54.4h`, 17.0% censored), NYPD (`1.3h`, 0% censored).

## Slide 6: Complication 2 - Case-Mix-Adjusted Agency Benchmarking
- **Action Title:** Even after controlling for problem mix, HPD (1.70x) and DOT (1.40x) run slower than expected.
- **Visual:** Case-mix Observed-to-Expected (O/E) horizontal bar chart with `1.0x` benchmark line + Workload Pressure Prioritization Index (`HPD 80.5 / High`).
- **Caveat:** Observational benchmarking only; reflects workflow/case complexity, not employee productivity or staffing capacity.

## Slide 7: Complication 3 - Backlog Accumulation & SLA Governance Gap
- **Action Title:** 22.5% of requests lack an official SLA rule while 25.8% of mapped open backlog is already overdue.
- **Visual:** Split view: SLA Coverage (`76.9% MAPPED`, `22.5% UNMAPPED`, `0.6% NOT_MANAGED`) + Reconstructed Historical Backlog & Overdue trend.
- **Evidence:** DOT (`36.5%` coverage) and HPD (`64.6%` coverage, `36.6%` closed SLA compliance, `2,191` overdue open) represent the largest governance and compliance gaps.

## Slide 8: Complication 4 - Geographic Hotspots & Recurrence Clusters
- **Action Title:** Bronx faces the steepest resolution strain, driven by recurring Heat/Hot Water clusters.
- **Visual:** Single-axis Borough Median Resolution chart (`Bronx 22.6h` vs `7.0h` city median) + ZIP Hotspot Quadrant Scatter (`Demand Z` vs `Resolution Z`) + Top Recurring ZIPs (`10002 Traffic`, `11101 Illegal Parking`, `11226 / 10458 / 10468 Heat/Hot Water`).
- **Caveat:** Not population-normalized; recurring ZIP requests do not prove identical physical incidents.

## Slide 9: Forward Outlook - 30/60/90-Day Workload Forecasting
- **Action Title:** Holt-Winters achieves 6.18% WAPE on 720 days of history and projects ~300k requests per 30 days.
- **Visual:** 90-day forecast fan chart (80%/95% PI) + 4-fold rolling-origin backtest comparison table (`Holt-Winters 6.18%` vs `Seasonal Naive 6.77%` vs `Moving Average 7.46%`).
- **Stress-Test Ceiling:** Upper 95% PI reaches `362k-396k` per 30-day block during winter surges (volume forecast != staffing headcount).

## Slide 10: Resolution - Prioritized Recommendations & Ownership Roadmap
- **Action Title:** Five evidence-based interventions prioritized by operational impact and measurable KPIs.
- **Structured Matrix (from `reports/business_recommendations.md`):**
  1. **[High | HPD Ops]** Winter triage workflow for `Heat/Hot Water` & `Unsanitary Condition` in ZIPs `11226`, `10458`, `10468` (KPI: overdue open `< 1,500`, `S(72h) < 60%`).
  2. **[High | City Ops]** Institutionalize Kaplan-Meier medians + timestamp-reconstructed backlog in monthly reviews.
  3. **[Medium | 311 Governance]** Refresh Official SLA taxonomy (`cs9t-e3x8`) for DOT/HPD `UNMAPPED` queues (KPI: coverage `> 85%`).
  4. **[Medium | Geo Planning]** Pilot corridor enforcement/reviews in recurring ZIPs `10002`, `11101`, `11222`, `11214`.
  5. **[Medium | Resource Planning]** Monthly `holt_winters_add_7d` refresh using 95% upper bound for surge stress-testing (KPI: rolling WAPE `< 7.0%`).
