import { AlertTriangle, CheckCircle2 } from "lucide-react";

export interface WatchlistFlag {
  entity: string;
  severity: "Critical" | "Watch";
  metricLabel: string;
  observed: string;
  threshold: string;
}

interface ExceptionWatchlistProps {
  title: string;
  subtitle: string;
  flags: WatchlistFlag[];
  emptyMessage?: string;
}

export function ExceptionWatchlist({
  title,
  subtitle,
  flags,
  emptyMessage = "No entities currently breach monitoring thresholds for this filter.",
}: ExceptionWatchlistProps) {
  return (
    <section className="bg-white border border-[rgba(15,23,42,0.09)] rounded-xl p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
        <span className="text-xs font-medium text-[#475569] tabular-nums">
          {flags.length} {flags.length === 1 ? "flag" : "flags"} active
        </span>
      </div>

      {flags.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-[#047857] bg-[#ECFDF5] rounded-lg px-3.5 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{emptyMessage}</span>
        </div>
      ) : (
        <div className="divide-y divide-[#F1F5F9]">
          {flags.map((flag) => (
            <div
              key={`${flag.entity}-${flag.metricLabel}`}
              className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                    flag.severity === "Critical"
                      ? "bg-[#FEF2F2] text-[#B91C1C]"
                      : "bg-[#FFFBEB] text-[#B45309]"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                  {flag.severity}
                </span>
                <span className="font-medium text-[#0F172A] truncate">{flag.entity}</span>
                <span className="text-xs text-[#64748B]">{flag.metricLabel}</span>
              </div>
              <div className="text-xs tabular-nums text-right">
                <span className="font-semibold text-[#0F172A]">{flag.observed}</span>
                <span className="text-[#64748B] ml-2">(threshold: {flag.threshold})</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
