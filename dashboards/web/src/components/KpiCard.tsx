import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Minus } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string;
  anchor: string;
  status?: "neutral" | "good" | "warn" | "alert";
  statusLabel?: string;
  direction?: "up" | "down" | "flat";
}

const STATUS_CLASSES: Record<NonNullable<KpiCardProps["status"]>, string> = {
  neutral: "text-[var(--cw-ink-secondary)] bg-[var(--cw-surface-subtle)]",
  good: "text-[var(--cw-good)] bg-[var(--cw-good-soft)]",
  warn: "text-[var(--cw-warn)] bg-[var(--cw-warn-soft)]",
  alert: "text-[var(--cw-alert)] bg-[var(--cw-alert-soft)]",
};

export function KpiCard({
  label,
  value,
  anchor,
  status = "neutral",
  statusLabel,
  direction = "flat",
}: KpiCardProps) {
  const StatusIcon =
    status === "good"
      ? CheckCircle2
      : status === "alert" || status === "warn"
        ? AlertTriangle
        : direction === "up"
          ? ArrowUpRight
          : direction === "down"
            ? ArrowDownRight
            : Minus;

  return (
    <div className="bg-[var(--cw-surface)] border border-[var(--cw-border)] rounded-xl p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--cw-ink-secondary)]">{label}</p>
        {statusLabel && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${STATUS_CLASSES[status]}`}
          >
            <StatusIcon className="w-3 h-3 shrink-0" strokeWidth={1.75} />
            {statusLabel}
          </span>
        )}
      </div>

      <div>
        <p className="text-[28px] leading-tight font-medium text-[var(--cw-ink-primary)] tabular-nums tracking-tight">
          {value}
        </p>
        <p className="mt-1.5 text-xs text-[var(--cw-ink-muted)] tabular-nums">{anchor}</p>
      </div>
    </div>
  );
}
