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
  emptyMessage = "No operational entities currently breach monitoring thresholds for this selection.",
}: ExceptionWatchlistProps) {
  return (
    <section className="bg-[var(--cw-surface)] border border-[var(--cw-border)] rounded-xl p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[var(--cw-ink-primary)]">{title}</h3>
          <p className="text-xs text-[var(--cw-ink-muted)] mt-0.5">{subtitle}</p>
        </div>
        <span className="text-xs font-medium text-[var(--cw-ink-secondary)] tabular-nums">
          {flags.length} {flags.length === 1 ? "alert" : "alerts"} active
        </span>
      </div>

      {flags.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-[var(--cw-good)] bg-[var(--cw-good-soft)] rounded-lg px-3.5 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{emptyMessage}</span>
        </div>
      ) : (
        <div className="divide-y divide-[var(--cw-row-border)]">
          {flags.map((flag) => (
            <div
              key={`${flag.entity}-${flag.metricLabel}`}
              className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                    flag.severity === "Critical"
                      ? "bg-[var(--cw-alert-soft)] text-[var(--cw-alert)]"
                      : "bg-[var(--cw-warn-soft)] text-[var(--cw-warn)]"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                  {flag.severity}
                </span>
                <span className="font-medium text-[var(--cw-ink-primary)] truncate">
                  {flag.entity}
                </span>
                <span className="text-xs text-[var(--cw-ink-muted)]">{flag.metricLabel}</span>
              </div>
              <div className="text-xs tabular-nums text-right">
                <span className="font-semibold text-[var(--cw-ink-primary)]">{flag.observed}</span>
                <span className="text-[var(--cw-ink-muted)] ml-2">
                  (Benchmark: {flag.threshold})
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
