import { Suspense, lazy, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClockAlert,
  LayoutDashboard,
  MapPin,
  Moon,
  Sun,
} from "lucide-react";
import type { DashboardBundle } from "./types";

const ExecutiveOverview = lazy(() =>
  import("./pages/ExecutiveOverview").then((m) => ({ default: m.ExecutiveOverview }))
);
const AgencyPerformance = lazy(() =>
  import("./pages/AgencyPerformance").then((m) => ({ default: m.AgencyPerformance }))
);
const BacklogSla = lazy(() =>
  import("./pages/BacklogSla").then((m) => ({ default: m.BacklogSla }))
);
const GeographicIntel = lazy(() =>
  import("./pages/GeographicIntel").then((m) => ({ default: m.GeographicIntel }))
);
const DemandPlanning = lazy(() =>
  import("./pages/DemandPlanning").then((m) => ({ default: m.DemandPlanning }))
);

type PageKey = "executive" | "agency" | "backlog_sla" | "geography" | "planning";

const NAV_ITEMS: { key: PageKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "executive", label: "Executive overview", icon: LayoutDashboard },
  { key: "agency", label: "Agency performance", icon: BarChart3 },
  { key: "backlog_sla", label: "Backlog & SLA", icon: ClockAlert },
  { key: "geography", label: "Geographic intelligence", icon: MapPin },
  { key: "planning", label: "Demand & planning", icon: Activity },
];

function getInitialTheme(): boolean {
  try {
    const saved = localStorage.getItem("civic_watch_theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
    // Ignore storage access errors
  }
  return false;
}

export function App() {
  const [page, setPage] = useState<PageKey>("executive");
  const [drillAgency, setDrillAgency] = useState<string>("ALL");
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme);
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("civic_watch_theme", isDark ? "dark" : "light");
    } catch {
      // Ignore storage write errors
    }
  }, [isDark]);

  useEffect(() => {
    fetch("./data/dashboard_data.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<DashboardBundle>;
      })
      .then(setBundle)
      .catch((err: unknown) => setError(String(err)));
  }, []);

  const handleDrillToAgency = (agencyCode: string) => {
    setDrillAgency(agencyCode);
    setPage("backlog_sla");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cw-bg)] text-[var(--cw-ink-primary)]">
      <header className="bg-[var(--cw-header-bg)] text-white border-b border-white/10">
        <div className="max-w-[1400px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-[#34D399]" aria-hidden="true" />
            <div>
              <h1 className="text-base font-semibold tracking-tight">Civic Watch</h1>
              <p className="text-xs text-slate-300">
                Public Service Operations Intelligence
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {bundle && (
              <div className="text-xs text-slate-300 tabular-nums text-right hidden sm:block">
                <span>Reporting cutoff: {bundle.executive_kpis.snapshot_cutoff.slice(0, 10)}</span>
                <span className="mx-2 text-slate-500">|</span>
                <span>{bundle.executive_kpis.total_requests.toLocaleString()} service requests</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </div>

        <nav
          aria-label="Dashboard sections"
          className="max-w-[1400px] mx-auto px-6 flex overflow-x-auto gap-1 border-t border-white/10"
        >
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = page === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setPage(key)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  active
                    ? "border-white text-white bg-white/10"
                    : "border-transparent text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-8">
        {error && (
          <div className="bg-[var(--cw-alert-soft)] border border-[var(--cw-border)] text-[var(--cw-alert)] rounded-xl p-4 text-sm">
            Operational dataset could not be loaded ({error}). Refresh the data export and reload the page.
          </div>
        )}
        {!error && !bundle && (
          <div className="text-sm text-[var(--cw-ink-secondary)] py-16 text-center">
            Loading operational data...
          </div>
        )}
        {bundle && (
          <Suspense
            fallback={
              <div className="text-sm text-[var(--cw-ink-secondary)] py-16 text-center">
                Loading view...
              </div>
            }
          >
            {page === "executive" && (
              <ExecutiveOverview data={bundle} isDark={isDark} onDrillAgency={handleDrillToAgency} />
            )}
            {page === "agency" && (
              <AgencyPerformance data={bundle} isDark={isDark} onDrillAgency={handleDrillToAgency} />
            )}
            {page === "backlog_sla" && (
              <BacklogSla
                data={bundle}
                isDark={isDark}
                selectedAgency={drillAgency}
                onSelectAgency={setDrillAgency}
              />
            )}
            {page === "geography" && <GeographicIntel data={bundle} isDark={isDark} />}
            {page === "planning" && <DemandPlanning data={bundle} isDark={isDark} />}
          </Suspense>
        )}
      </main>

      <footer className="border-t border-[var(--cw-border)] bg-[var(--cw-surface)] py-3.5 px-6 text-xs text-[var(--cw-ink-muted)]">
        <div className="max-w-[1400px] mx-auto flex flex-wrap justify-between gap-2">
          <span>
            Independent operational analysis based on public New York City 311 service request records.
          </span>
          <span>Civic Watch | Public Service Operations Analytics</span>
        </div>
      </footer>
    </div>
  );
}
export default App;
