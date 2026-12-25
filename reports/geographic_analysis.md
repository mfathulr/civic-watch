# Geographic & Recurrence Intelligence Report - Civic Watch

## 1. Business Question

Which NYC boroughs and ZIP codes generate the highest service demand, experience the slowest resolution or lowest SLA attainment, and show persistent problem recurrence?

## 2. Geographic Quality Assessment

- Across **98,295** standardized requests, valid NYC coordinates cover **98.50%** overall (`99.05%` in Bronx, `98.89%` in Brooklyn, `98.88%` in Manhattan, `97.78%` in Queens, `97.33%` in Staten Island).
- Only `117` rows (`0.12%`) fall into `UNSPECIFIED` borough (coordinate validity `5.98%`) and are excluded from ZIP-level hotspot classification.

## 3. Borough-Level Service Performance

| Borough | Total Requests | Demand Share | Cohort Closure Rate | Median Resolution (h) | P90 Resolution (h) | Closed SLA Compliance | Open Overdue Rate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BROOKLYN | 30,048 | 30.57% | 87.54% | 5.02 | 142.36 | 81.58% | 24.78% |
| QUEENS | 22,650 | 23.04% | 89.12% | 4.26 | 129.13 | 85.37% | 28.01% |
| BRONX | 21,198 | 21.57% | 83.36% | 22.56 | 209.85 | 73.61% | 30.67% |
| MANHATTAN | 20,793 | 21.15% | 82.51% | 10.94 | 157.75 | 79.59% | 21.34% |
| STATEN ISLAND | 3,489 | 3.55% | 90.63% | 6.15 | 126.03 | 89.92% | 23.76% |
| UNSPECIFIED | 117 | 0.12% | 60.68% | 26.60 | 215.82 | 86.54% | 10.00% |

## 4. Top Recurring ZIP-Problem Clusters

| Borough | ZIP Code | Problem | Requests (9-Day Window) | Requests / Active Day | Median Hours Between Requests |
| --- | --- | --- | --- | --- | --- |
| MANHATTAN | 10002 | Traffic | 487 | 54.11 | 0.02 |
| QUEENS | 11101 | Illegal Parking | 453 | 50.33 | 0.19 |
| BROOKLYN | 11226 | Heat/Hot Water | 399 | 44.33 | 0.27 |
| BROOKLYN | 11222 | Illegal Parking | 386 | 42.89 | 0.25 |
| BROOKLYN | 11214 | Noise - Residential | 381 | 42.33 | 0.21 |
| BRONX | 10458 | Heat/Hot Water | 359 | 39.89 | 0.35 |
| BRONX | 10468 | Heat/Hot Water | 356 | 39.56 | 0.32 |

## 5. Interpretation & Limitations

- **Bronx Dual-Risk Pattern:** Bronx combines high demand (21.57%) with the longest median resolution time (22.56h), lowest closed SLA compliance (73.61%), and highest open overdue rate (30.67%). Recurring `Heat/Hot Water` clusters in `10458` and `10468` (multi-day HPD workflows) are major structural contributors.
- **Population & Reporting Caveat:** Raw request counts are NOT population-normalized and reflect citizen reporting behavior rather than underlying physical incidence rates.
- **Incident Identity Caveat:** Recurring requests within the same ZIP code and problem category do NOT establish that multiple requests refer to the same physical incident.
