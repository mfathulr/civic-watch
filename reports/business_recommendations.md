# Business Recommendations Report - Civic Watch

Evidence-based operational recommendations synthesized from SQL analytical marts, Kaplan-Meier survival analysis, case-mix benchmarking, geospatial/recurrence analysis, and 24-month rolling-origin workload forecasting.

> **Analytical Disclaimer:** All findings below are derived from an independent analytical simulation using public NYC Open Data (`erm2-nwe9` and `cs9t-e3x8`). No causal claims or employee productivity assessments are implied.

---

## Recommendation 1: Prioritize Housing & Heating Backlog Triage in HPD High-Recurrence ZIPs

| Element | Detail |
| --- | --- |
| **Finding** | HPD accounts for 31.76% of citywide demand (31,220 requests) while holding the highest Workload Pressure Index (80.45, High tier), 2,191 overdue open requests, and a 36.63% closed SLA compliance rate (on 64.55% SLA coverage). |
| **Evidence** | Kaplan-Meier survival analysis shows HPD median time-to-close is **108.46 hours** once 28.14% right-censored open requests are included (vs 89.66h naive closed median), with 71.71% of requests still open at 72 hours and a case-mix O/E ratio of **1.702**. `Heat/Hot Water` (11,526 requests; 82.96h median) and `Unsanitary Condition` (3,085 requests; 210.92h median) are top backlog drivers, heavily clustered in Brooklyn `11226` (399 req) and Bronx `10458` / `10468` (359 / 356 req). |
| **Diagnosis** | Multi-day inspection and landlord-compliance workflows in winter housing categories generate persistent inflow-outflow imbalance and long right-tail durations, particularly in Bronx (22.56h borough median, 30.67% open overdue rate). |
| **Business Implication** | Unchecked aging in housing and heating categories directly elevates resident safety risk during winter peaks and drives citywide overdue backlog growth. |
| **Recommendation** | Establish a targeted winter triage workflow for HPD `Heat/Hot Water` and `Unsanitary Condition` queues in top recurring ZIPs (`11226`, `10458`, `10468`), separating rapid-verification inspections from complex multi-visit enforcement cases. |
| **Priority** | **High** |
| **Measurement** | Reduction in HPD `S(72h)` survival probability, reduction in overdue open count (`2,191` baseline), and improvement in HPD closed SLA compliance (`36.63%` baseline). |
| **Limitation** | Dataset lacks HPD inspector staffing, shift schedules, and landlord response logs; operational interventions must be validated against internal agency capacity. |

---

## Recommendation 2: Adopt Right-Censored Monitoring for Long-Tail Infrastructure Agencies (DOT & HPD)

| Element | Detail |
| --- | --- |
| **Finding** | Naive closed-only resolution medians systematically underestimate true time-to-close for agencies with substantial open backlogs. |
| **Evidence** | For **DOT**, naive closed median is **27.78 hours**, whereas the Kaplan-Meier right-censored median is **54.41 hours** (+95.9% higher when 16.96% open requests are included). For **HPD**, naive closed median underestimates KM median by 18.80 hours (89.66h vs 108.46h). |
| **Diagnosis** | Standard operational dashboards that report only closed-ticket averages or medians omit unresolved requests still aging in the queue. |
| **Business Implication** | Leadership reviewing only closed-ticket metrics receives an overly optimistic signal of service speed precisely when queues are backing up. |
| **Recommendation** | Institutionalize Kaplan-Meier median resolution time, `S(72h)` open probability, and timestamp-reconstructed historical backlog (`fact_daily_agency_backlog`) in monthly executive operations reviews alongside closed-cohort KPIs. |
| **Priority** | **High** |
| **Measurement** | Adoption of dual closed-cohort + open-backlog reporting in executive dashboards and narrowing gap between naive closed median and KM median. |
| **Limitation** | KM estimates assume non-informative censoring within the observation window and require consistent historical snapshot depth. |

---

## Recommendation 3: Close Official SLA Governance Gaps (22.51% Unmapped Requests)

| Element | Detail |
| --- | --- |
| **Finding** | 22.51% of service requests (22,123 of 98,295) cannot be matched to an official numeric SLA (`UNMAPPED`), and 0.63% (616) map to `SLA Not Managed by 311`. Coverage varies dramatically by agency (e.g., DOT 36.49%, HPD 64.55%, vs NYPD 99.68% and DEP 99.83%). |
| **Evidence** | Official SLA reference dataset (`cs9t-e3x8`) was last updated March 2024, contains 4 duplicate rule keys, and does not reflect all active problem/detail taxonomy entries introduced through December 2025. |
| **Diagnosis** | Taxonomy drift between NYC 311 active problem categories and the March 2024 SLA table creates blind spots in service-level accountability. |
| **Business Implication** | Nearly one-quarter of citizen requests operate without a transparent external service-level benchmark, risking misleading compliance scores if unmapped records are misclassified. |
| **Recommendation** | Coordinate with NYC 311 Open Data governance to reconcile high-volume `UNMAPPED` agency-problem pairs (starting with DOT and HPD), refresh `cs9t-e3x8`, and enforce explicit `SLA Coverage %` reporting next to every `Closed SLA Compliance %` metric. |
| **Priority** | **Medium** |
| **Measurement** | Increase in citywide `sla_coverage_pct` from `76.87%` baseline and DOT/HPD coverage above `85%`. |
| **Limitation** | Some request types may intentionally remain outside 311-managed SLAs (`NOT_MANAGED`) due to inter-agency handoffs. |

---

## Recommendation 4: Deploy Proactive Area Inspections on High-Frequency Recurring ZIP Clusters

| Element | Detail |
| --- | --- |
| **Finding** | A small set of ZIP-problem pairs generate 39 to 54 requests per active day with median inter-arrival times under 25 minutes. |
| **Evidence** | Top recurring clusters include Manhattan `10002` `Traffic` (487 req, 54.11/day, 0.02h median inter-arrival), Queens `11101` `Illegal Parking` (453 req, 50.33/day, 0.19h), Brooklyn `11222` / `11204` / `11201` `Illegal Parking` (355-386 req each), and Brooklyn `11214` `Noise - Residential` (381 req). |
| **Diagnosis** | Persistent localized demand spikes create repeated dispatch overhead even when individual ticket resolution is fast (e.g., NYPD median 1.31h). |
| **Business Implication** | Reactive ticket-by-ticket dispatch in high-recurrence corridors consumes recurring field capacity without addressing structural hot spots. |
| **Recommendation** | Pilot targeted corridor-level enforcement or signage/engineering reviews in top recurring ZIP-problem clusters (`10002`, `11101`, `11222`, `11214`) to evaluate whether proactive interventions lower repeat call density. |
| **Priority** | **Medium** |
| **Measurement** | Change in `requests_per_active_day` and `median_hours_between_requests` in pilot ZIP codes vs non-pilot comparison ZIPs. |
| **Limitation** | Recurring 311 requests in a ZIP code do NOT prove identical physical incidents and are not population-normalized; field verification is required before attributing root causes. |

---

## Recommendation 5: Use Validated 30/60/90-Day Forecast Bands for Operational Readiness Stress-Testing

| Element | Detail |
| --- | --- |
| **Finding** | Citywide incoming demand is projected at ~300,000 requests per 30-day period over the next 90 days (`301,642` in days 1-30; `299,653` in days 31-60; `302,817` in days 61-90), with 95% upper bounds reaching `362k-396k`. |
| **Evidence** | On 720 continuous daily observations (`2025-01-03` to `2026-12-23`), `holt_winters_add_7d` achieved **6.18% WAPE** (MAE `680.68` req/day) across 4-fold rolling-origin backtesting, outperforming `seasonal_naive_7d` (6.77% WAPE) and `moving_average_14d` (7.46% WAPE). |
| **Diagnosis** | Strong weekly seasonality plus winter demand volatility drives predictable baseline volume with upside tail risk during extreme cold snaps. |
| **Business Implication** | Planning solely on static historical averages risks under-preparing for 15-30% short-term volume surges. |
| **Recommendation** | Integrate monthly refreshed `holt_winters_add_7d` projections into agency operational readiness reviews, using the point forecast for baseline queue planning and the upper 95% PI as a winter surge stress-test scenario. |
| **Priority** | **Medium** |
| **Measurement** | Out-of-sample rolling WAPE maintained below `7.0%` and actual 30-day volume coverage within the 95% prediction interval. |
| **Limitation** | Demand volume forecasts do NOT translate directly into staffing headcount recommendations without agency labor, shift, and productivity data. |
