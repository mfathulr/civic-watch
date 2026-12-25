import { Suspense, lazy, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClockAlert,
  Globe,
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

          <div className="flex items-center gap-2.5 sm:gap-3">
            {bundle && (
              <div className="text-xs text-slate-300 tabular-nums text-right hidden md:block mr-1">
                <span>Reporting cutoff: {bundle.executive_kpis.snapshot_cutoff.slice(0, 10)}</span>
                <span className="mx-2 text-slate-500">|</span>
                <span>{bundle.executive_kpis.total_requests.toLocaleString()} service requests</span>
              </div>
            )}
            <a
              href="https://fathul.codesfolio.workers.dev/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Visit personal portfolio website"
              title="Portfolio Website"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-200 bg-white/10 hover:bg-white/15 hover:text-white border border-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Globe className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/mfathulr/civic-watch"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View Civic Watch source repository on GitHub"
              title="GitHub Repository"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-200 bg-white/10 hover:bg-white/15 hover:text-white border border-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 fill-current"
                aria-hidden="true"
              >
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
            <a
              href="https://www.linkedin.com/in/muhammadfathul/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Connect on LinkedIn"
              title="LinkedIn Profile"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-200 bg-white/10 hover:bg-white/15 hover:text-white border border-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 fill-current"
                aria-hidden="true"
              >
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
              </svg>
            </a>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
