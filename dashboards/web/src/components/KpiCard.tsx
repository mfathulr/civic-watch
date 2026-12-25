import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Minus } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string;
  anchor: string;
  status?: "neutral" | "good" | "warn" | "alert";
  statusLabel?: string;
  direction?: "up" | "down" | "flat";
}

const STATUS_STYLES: Record<
  NonNullable<KpiCardProps["status"]>,
  { badge: string; bar: string }
> = {
  neutral: { badge: "text-[#475569] bg-[#F1F5F9]", bar: "bg-[#1D4ED8]" },
  good: { badge: "text-[#047857] bg-[#ECFDF5]", bar: "bg-[#047857]" },
  warn: { badge: "text-[#B45309] bg-[#FFFBEB]", bar: "bg-[#B45309]" },
  alert: { badge: "text-[#B91C1C] bg-[#FEF2F2]", bar: "bg-[#B91C1C]" },
};

export function KpiCard({
  label,
  value,
  anchor,
  status = "neutral",
  statusLabel,
  direction = "flat",
}: KpiCardProps) {
  const style = STATUS_STYLES[status];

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
    <div className="bg-white border border-[rgba(15,23,42,0.09)] rounded-xl p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[#475569]">{label}</p>
        {statusLabel && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${style.badge}`}
          >
            <StatusIcon className="w-3 h-3 shrink-0" strokeWidth={1.75} />
            {statusLabel}
          </span>
        )}
      </div>

      <div>
        <p className="text-[28px] leading-tight font-medium text-[#0F172A] tabular-nums tracking-tight">
          {value}
        </p>
        <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">{anchor}</p>
      </div>
    </div>
  );
}
