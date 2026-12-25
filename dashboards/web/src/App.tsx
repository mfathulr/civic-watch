import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClockAlert,
  LayoutDashboard,
  MapPin,
} from "lucide-react";
import { AgencyPerformance } from "./pages/AgencyPerformance";
import { BacklogSla } from "./pages/BacklogSla";
import { DemandPlanning } from "./pages/DemandPlanning";
import { ExecutiveOverview } from "./pages/ExecutiveOverview";
import { GeographicIntel } from "./pages/GeographicIntel";
import type { DashboardBundle } from "./types";

type PageKey = "executive" | "agency" | "backlog_sla" | "geography" | "planning";

const NAV_ITEMS: { key: PageKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "executive", label: "Executive Overview", icon: LayoutDashboard },
  { key: "agency", label: "Agency Performance", icon: BarChart3 },
  { key: "backlog_sla", label: "Backlog & SLA", icon: ClockAlert },
  { key: "geography", label: "Geographic Intel", icon: MapPin },
  { key: "planning", label: "Demand & Planning", icon: Activity },
];

export function App() {
  const [page, setPage] = useState<PageKey>("executive");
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

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-[#0F2744] text-white border-b border-[#1E3A5F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Civic Watch: Public Service Operations Intelligence
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              NYC 311 Service Requests (erm2-nwe9) & Official SLA (cs9t-e3x8)
            </p>
          </div>
          {bundle && (
            <div className="text-xs text-slate-300 tabular-nums text-right">
              <div>Snapshot cutoff: {bundle.executive_kpis.snapshot_cutoff.slice(0, 16).replace("T", " ")}</div>
              <div>{bundle.executive_kpis.total_requests.toLocaleString()} canonical requests</div>
            </div>
          )}
        </div>

        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 border-t border-[#1E3A5F]">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = page === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setPage(key)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-white text-white bg-[#17365C]"
                    : "border-transparent text-slate-300 hover:text-white hover:bg-[#143052]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-[#B91C1C] rounded-md p-4 text-sm">
            Failed to load curated dashboard data ({error}). Run <code>python scripts/export_dashboard_data.py</code> first.
          </div>
        )}
        {!error && !bundle && (
          <div className="text-sm text-[#475569] py-12 text-center">
            Loading curated operational marts...
          </div>
        )}
        {bundle && (
          <>
            {page === "executive" && <ExecutiveOverview data={bundle} />}
            {page === "agency" && <AgencyPerformance data={bundle} />}
            {page === "backlog_sla" && <BacklogSla data={bundle} />}
            {page === "geography" && <GeographicIntel data={bundle} />}
            {page === "planning" && <DemandPlanning data={bundle} />}
          </>
        )}
      </main>

      <footer className="border-t border-[#DDE3EA] bg-white py-3 px-4 sm:px-6 text-xs text-[#64748B]">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between gap-2">
          <span>{bundle?.meta.disclaimer ?? "Independent analytical simulation using NYC Open Data."}</span>
          <span>DA03 Portfolio | Local-first DuckDB + SQL + React</span>
        </div>
      </footer>
    </div>
  );
}
export default App;
