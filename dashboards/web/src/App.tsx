import { Suspense, lazy, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClockAlert,
  LayoutDashboard,
  MapPin,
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
  { key: "geography", label: "Geographic intel", icon: MapPin },
  { key: "planning", label: "Demand & planning", icon: Activity },
];

export function App() {
  const [page, setPage] = useState<PageKey>("executive");
  const [drillAgency, setDrillAgency] = useState<string>("ALL");
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    <div className="min-h-screen flex flex-col bg-[#F6F8FA]">
      <header className="bg-[#0F2537] text-white border-b border-white/10">
        <div className="max-w-[1400px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-[#34D399]" aria-hidden="true" />
            <div>
              <h1 className="text-base font-semibold tracking-tight">Civic Watch</h1>
              <p className="text-xs text-slate-300">
                NYC 311 public service operations intelligence
              </p>
            </div>
          </div>
          {bundle && (
            <div className="text-xs text-slate-300 tabular-nums text-right">
              <span>Snapshot cutoff {bundle.executive_kpis.snapshot_cutoff.slice(0, 10)}</span>
              <span className="mx-2 text-slate-500">|</span>
              <span>{bundle.executive_kpis.total_requests.toLocaleString()} requests</span>
            </div>
          )}
        </div>

        <nav
          aria-label="Dashboard chapters"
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
          <div className="bg-[#FEF2F2] border border-red-200 text-[#B91C1C] rounded-xl p-4 text-sm">
            Unable to load curated dashboard data ({error}). Run{" "}
            <code>python scripts/export_dashboard_data.py</code> to regenerate the JSON snapshot.
          </div>
        )}
        {!error && !bundle && (
          <div className="text-sm text-[#475569] py-16 text-center">
            Loading curated operational marts...
          </div>
        )}
        {bundle && (
          <Suspense
            fallback={
              <div className="text-sm text-[#475569] py-16 text-center">Loading view...</div>
            }
          >
            {page === "executive" && (
              <ExecutiveOverview data={bundle} onDrillAgency={handleDrillToAgency} />
            )}
            {page === "agency" && (
              <AgencyPerformance data={bundle} onDrillAgency={handleDrillToAgency} />
            )}
            {page === "backlog_sla" && (
              <BacklogSla
                data={bundle}
                selectedAgency={drillAgency}
                onSelectAgency={setDrillAgency}
              />
            )}
            {page === "geography" && <GeographicIntel data={bundle} />}
            {page === "planning" && <DemandPlanning data={bundle} />}
          </Suspense>
        )}
      </main>

      <footer className="border-t border-[rgba(15,23,42,0.08)] bg-white py-3.5 px-6 text-xs text-[#64748B]">
        <div className="max-w-[1400px] mx-auto flex flex-wrap justify-between gap-2">
          <span>{bundle?.meta.disclaimer ?? "Independent analytical simulation using NYC Open Data."}</span>
          <span>Civic Watch (DA03) | DuckDB + SQL + React</span>
        </div>
      </footer>
    </div>
  );
}
export default App;
