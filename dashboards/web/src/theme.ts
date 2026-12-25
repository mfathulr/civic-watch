export interface ChartTheme {
  grid: string;
  tick: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  primary: string;
  accent: string;
  alert: string;
  good: string;
  warn: string;
  barNeutral: string;
  barSecondary: string;
  refLine: string;
}

export function getChartTheme(isDark: boolean): ChartTheme {
  if (isDark) {
    return {
      grid: "#21262D",
      tick: "#9DA7B3",
      axis: "#30363D",
      tooltipBg: "#161B22",
      tooltipBorder: "#30363D",
      tooltipText: "#E6EDF3",
      primary: "#E6EDF3",
      accent: "#60A5FA",
      alert: "#F87171",
      good: "#34D399",
      warn: "#FBBF24",
      barNeutral: "#484F58",
      barSecondary: "#6E7681",
      refLine: "#8B949E",
    };
  }
  return {
    grid: "#EEF2F6",
    tick: "#64748B",
    axis: "#CBD5E1",
    tooltipBg: "#FFFFFF",
    tooltipBorder: "#E2E8F0",
    tooltipText: "#0F172A",
    primary: "#0F2537",
    accent: "#1D4ED8",
    alert: "#B91C1C",
    good: "#047857",
    warn: "#B45309",
    barNeutral: "#CBD5E1",
    barSecondary: "#94A3B8",
    refLine: "#64748B",
  };
}
