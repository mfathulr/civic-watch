# Executive Summary: Civic Watch - Public Service Operations Intelligence

## 1. Project Overview

**Civic Watch** is an end-to-end public sector operations intelligence platform built on **NYC 311 Service Requests** (`erm2-nwe9`, >23.5M live records) and **Official 311 Service Level Agreements** (`cs9t-e3x8`, 3,563 rules). Designed with a local-first **DuckDB + Parquet + SQL + Python + React** architecture, the system transforms raw civic service logs into reproducible operational metrics, survival diagnostics, spatial intelligence, 90-day demand forecasts, and an interactive 5-page executive web dashboard.

## 2. Headline Operational Findings

- **Demand Concentration:** Across the 98,295-request canonical snapshot (`2026-11-26` to `2026-12-04`), just 5 problem categories (`Illegal Parking`, `Heat/Hot Water`, `Noise - Residential`, `Blocked Driveway`, `Unsanitary Condition`) generate **45.08%** of citywide demand.
- **Divergent Agency Dynamics & Censoring Bias:**
  - **NYPD** absorbs **38.89%** of volume with **1.31h median resolution** and **93.70% closed SLA compliance**.
  - **HPD** absorbs **31.76%** of volume with **80.45 Workload Pressure Index (High tier)**, **36.63% closed SLA compliance**, **2,191 overdue open requests**, and a **1.702 case-mix O/E ratio**.
  - Including right-censored open requests via **Kaplan-Meier survival analysis** reveals substantial downward bias in naive closed-only medians: **HPD** rises from `89.66h` to **`108.46h`** (+21%) and **DOT** nearly doubles from `27.78h` to **`54.41h`** (+96%).
- **SLA Governance Transparency:** Strict 1:1 hierarchical SLA mapping covers **76.87%** (`MAPPED`), while **22.51%** remain `UNMAPPED` (March 2024 SLA taxonomy gap) and **0.63%** are `NOT_MANAGED`. Closed SLA compliance (`80.86%`) and open overdue rate (`25.83%`) are strictly separated.
- **Geographic Strain:** **Brooklyn** leads raw demand (`30.57%`), while **Bronx** faces the steepest resolution strain (**22.56h** median resolution, **73.61%** closed SLA compliance, **30.67%** open overdue rate), concentrated around recurring `Heat/Hot Water` clusters (`10458`, `10468`).
- **90-Day Workload Outlook:** Evaluated across **720 continuous daily observations** (`2025-01-03` to `2026-12-23`) via 4-fold rolling-origin backtesting, **Holt-Winters (`holt_winters_add_7d`)** achieved **6.18% WAPE** (outperforming Seasonal Naive 6.77% and Moving Average 7.46%) and projects **~300,000 requests per 30-day block** over the next 90 days.

## 3. Core Methodological Differentiators

1. **Timestamp-Based Historical Backlog Reconstruction (`DEC-003`):** Reconstructs daily open backlog from `created_timestamp` and `closed_timestamp` rather than filtering current `status`.
2. **Right-Censored Survival Analysis (`DEC-011`):** Vectorized Kaplan-Meier estimator with 95% Greenwood confidence intervals and Bonferroni-adjusted Log-Rank tests.
3. **Case-Mix-Adjusted Agency Benchmarking (`DEC-011`):** Indirect O/E standardization + HC3-robust log-linear OLS controlling for `problem_group`, `borough`, and `is_weekend`.
4. **Dual SQL + Notebook Transparency (`DEC-005`):** Reproducible DuckDB SQL transformations paired with 9 executed Jupyter notebooks (Bahasa Indonesia explanations + English technical terminology).

## 4. Priority Action Summary

1. **[High]** Target winter triage workflows for HPD `Heat/Hot Water` and `Unsanitary Condition` queues in recurring hotspots (`11226`, `10458`, `10468`).
2. **[High]** Adopt Kaplan-Meier survival medians and timestamp-reconstructed backlog in executive reviews alongside closed-cohort KPIs.
3. **[Medium]** Refresh Official SLA taxonomy mappings for high-volume `UNMAPPED` categories (especially DOT and HPD) and always pair SLA compliance with SLA coverage.
4. **[Medium]** Pilot proactive area-level interventions in top recurring ZIP-problem corridors (`10002`, `11101`, `11222`, `11214`).
5. **[Medium]** Use monthly refreshed `holt_winters_add_7d` 30/60/90-day forecasts and 95% upper prediction bounds for operational surge stress-testing.
