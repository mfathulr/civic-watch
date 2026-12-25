# Statistical & Advanced Analytical Methodology - Civic Watch

Documentation of statistical methods implemented in `src/analytics/` and demonstrated in `notebooks/08_survival_analysis.ipynb`.

---

## 1. Right-Censored Survival Analysis (`survival.py`)

- **Problem:** Dropping open requests from time-to-close statistics creates downward censoring bias.
- **Event Definition:** `event_observed = 1` when `is_closed = TRUE` and `resolution_hours >= 0` (`duration = resolution_hours`).
- **Censoring Definition:** `event_observed = 0` (*right-censored*) when `is_open = TRUE` at the snapshot cutoff (`duration = current_age_hours`).
- **Estimator:** Product-limit **Kaplan-Meier estimator** $S(t)$ representing the probability a request remains open beyond elapsed time $t$ (hours), with **95% Greenwood confidence intervals** clipped to $[0, 1]$.
- **Hypothesis Testing:** Two-sample **Mantel-Haenszel Log-Rank test** (`scipy.stats.chi2`) with **Bonferroni multiple-comparison adjustment** across agency pairs.
- **Assumptions & Limitations:** Assumes non-informative censoring within the observation window. When censoring exceeds 50%, KM median time-to-close is reported as `None` (not estimable) rather than extrapolated.

---

## 2. Case-Mix-Adjusted Agency Benchmarking (`benchmarking.py`)

- **Problem:** Comparing agencies solely by raw average or median resolution time penalizes agencies handling structurally complex problem categories.
- **Indirect Standardization (O/E Ratio):**
  - Compute citywide median resolution time per `problem_group`.
  - Weight those citywide benchmarks by each agency's actual `problem_group` share to obtain `expected_casemix_hours`.
  - Compute `oe_ratio = stratified_observed_hours / expected_casemix_hours` (`< 1.0` faster than case-mix expectation; `> 1.0` slower than case-mix expectation).
- **Observational Regression Adjustment:**
  - Fits `log1p(resolution_hours) ~ C(agency_code) + C(problem_group) + C(borough) + is_weekend_int` via `statsmodels` OLS with **HC3 heteroskedasticity-robust standard errors**, reporting R-squared, 95% CIs, and p-values.
- **Non-Causal Caveat:** Observational adjustment controls only for measured covariates and must **never** be interpreted as causal agency efficiency or employee productivity.

---

## 3. Workload Pressure Prioritization Index (`workload_pressure.py`)

- **Purpose:** Descriptive operational triage index (0-100) combining four min-max normalized indicators per agency:
  - `total_requests` (weight `0.25`)
  - `open_requests` (weight `0.30`)
  - `overdue_open_requests` (weight `0.30`)
  - `backlog_to_closure_ratio = open_requests / max(closed_requests, 1)` (weight `0.15`)
- **Tiers:** `Low` (`0-25`), `Medium` (`25-55`), `High` (`>55`).
- **Caveat:** Explicitly labeled as an **analytical prioritization index**, NOT actual agency staffing capacity or an official government score.
