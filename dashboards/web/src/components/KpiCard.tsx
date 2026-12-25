interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  tone?: "default" | "good" | "warn" | "critical";
}

const TONE_BORDER: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "border-t-[#1D4ED8]",
  good: "border-t-[#047857]",
  warn: "border-t-[#B45309]",
  critical: "border-t-[#B91C1C]",
};

export function KpiCard({ label, value, subtitle, tone = "default" }: KpiCardProps) {
  return (
    <div
      className={`bg-white border border-[#DDE3EA] border-t-2 ${TONE_BORDER[tone]} rounded-md px-4 py-3.5`}
    >
      <p className="text-xs font-medium text-[#475569]">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-[#0F172A] tabular-nums tracking-tight">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-xs text-[#64748B]">{subtitle}</p>}
    </div>
  );
}
