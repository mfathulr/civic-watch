export interface ExecutiveKpis {
  total_requests: number;
  closed_requests: number;
  open_backlog: number;
  cohort_closure_rate_pct: number;
  median_resolution_hours: number;
  p90_resolution_hours: number;
  sla_coverage_pct: number;
  closed_sla_compliance_pct: number;
  open_overdue_rate_pct: number;
  window_start: string;
  window_end: string;
  snapshot_cutoff: string;
}

export interface SlaCoverageItem {
  sla_mapping_status: string;
  row_count: number;
  pct_share: number;
}

export interface DemandDailyItem {
  created_date: string;
  day_name: string;
  is_weekend: boolean;
  new_requests: number;
  closed_cohort_requests: number;
  open_cohort_requests: number;
  rolling_7d_avg_requests: number;
}

export interface ProblemParetoItem {
  demand_rank: number;
  problem: string;
  problem_group: string;
  total_requests: number;
  request_share_pct: number;
  cumulative_share_pct: number;
  median_resolution_hours: number | null;
}

export interface AgencyPerformanceItem {
  agency_code: string;
  agency_name: string;
  agency_group: string;
  total_requests: number;
  workload_share_pct: number;
  closed_requests: number;
  open_requests: number;
  cohort_closure_rate_pct: number;
  median_resolution_hours: number | null;
  p90_resolution_hours: number | null;
  sla_coverage_pct: number;
  closed_sla_compliance_pct: number | null;
  overdue_open_requests: number;
  open_overdue_rate_pct: number | null;
  expected_casemix_hours: number | null;
  oe_ratio: number | null;
  prioritization_index_0_100: number | null;
  pressure_tier: string | null;
}

export interface BacklogCityDailyItem {
  snapshot_date: string;
  open_backlog: number;
  inflow_new: number;
  outflow_closed: number;
  net_change: number;
  overdue_open: number;
}

export interface BacklogAgencyDailyItem {
  snapshot_date: string;
  agency_code: string;
  open_backlog_count: number;
  new_requests_on_date: number;
  closed_requests_on_date: number;
  overdue_open_count: number;
}

export interface AgingBucketItem {
  aging_bucket: string;
  open_requests: number;
  overdue_open: number;
}

export interface AgingTopProblemItem {
  agency_code: string;
  problem: string;
  open_requests: number;
  overdue_open: number;
  max_age_hours: number;
}

export interface SlaPerformanceItem {
  agency_code: string;
  problem: string;
  total_requests: number;
  sla_coverage_pct: number;
  eligible_closed_requests: number;
  closed_sla_compliance_pct: number | null;
  median_breach_hours_when_breached: number | null;
  eligible_open_requests: number;
  overdue_open_requests: number;
  open_overdue_rate_pct: number | null;
}

export interface BoroughPerformanceItem {
  borough: string;
  total_requests: number;
  demand_share_pct: number;
  cohort_closure_rate_pct: number;
  valid_coord_pct: number;
  median_resolution_hours: number | null;
  p90_resolution_hours: number | null;
  closed_sla_compliance_pct: number | null;
  open_overdue_rate_pct: number | null;
}

export interface ZipHotspotItem {
  borough: string;
  incident_zip: string;
  total_requests: number;
  median_resolution_hours: number;
  closed_sla_compliance_pct: number | null;
  dominant_problem: string;
  centroid_lat: number | null;
  centroid_lon: number | null;
  demand_zscore: number;
  resolution_zscore: number;
  hotspot_quadrant: string;
}

export interface RecurrenceItem {
  borough: string;
  incident_zip: string;
  problem: string;
  total_requests: number;
  active_days: number;
  requests_per_active_day: number;
  median_hours_between_requests: number | null;
  median_resolution_hours: number | null;
}

export interface SurvivalPoint {
  hour: number;
  survival_prob: number;
  ci_lower: number;
  ci_upper: number;
}

export interface SurvivalSummaryItem {
  agency_code: string;
  n_total: number;
  censoring_rate_pct: number;
  naive_closed_median_hours: number | null;
  km_median_hours: number | null;
  prob_still_open_24h: number | null;
  prob_still_open_72h: number | null;
  prob_still_open_168h: number | null;
}

export interface ForecastHistoryItem {
  request_date: string;
  total_requests: number;
}

export interface Forecast90dItem {
  forecast_date: string;
  horizon_day: number;
  horizon_band: string;
  model: string;
  point_forecast: number;
  pi80_lower: number;
  pi80_upper: number;
  pi95_lower: number;
  pi95_upper: number;
}

export interface ForecastBacktestItem {
  model: string;
  folds: number;
  mean_mae: number;
  mean_rmse: number;
  mean_wape_pct: number;
}

export interface DashboardBundle {
  meta: {
    exported_at_utc: string;
    project: string;
    source_datasets: string[];
    disclaimer: string;
  };
  executive_kpis: ExecutiveKpis;
  sla_coverage_breakdown: SlaCoverageItem[];
  demand_daily: DemandDailyItem[];
  problem_pareto: ProblemParetoItem[];
  agency_performance: AgencyPerformanceItem[];
  backlog_city_daily: BacklogCityDailyItem[];
  backlog_agency_daily: BacklogAgencyDailyItem[];
  aging_buckets: AgingBucketItem[];
  aging_top_problems: AgingTopProblemItem[];
  sla_performance: SlaPerformanceItem[];
  borough_performance: BoroughPerformanceItem[];
  zip_hotspots: ZipHotspotItem[];
  recurrence_top: RecurrenceItem[];
  survival_top_agencies: string[];
  survival_curves: Record<string, SurvivalPoint[]>;
  survival_summaries: SurvivalSummaryItem[];
  forecast_history: ForecastHistoryItem[];
  forecast_90d: Forecast90dItem[];
  forecast_backtest: ForecastBacktestItem[];
}
