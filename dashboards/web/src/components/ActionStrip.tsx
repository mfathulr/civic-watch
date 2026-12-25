export interface ActionItem {
  priority: "High" | "Medium";
  owner: string;
  action: string;
  metric: string;
}

export function ActionStrip({ items }: { items: ActionItem[] }) {
  return (
    <section className="bg-white border border-[rgba(15,23,42,0.09)] rounded-xl p-5 sm:p-6">
      <div className="mb-4">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">
          Recommended actions and ownership
        </h3>
        <p className="text-xs text-[#64748B] mt-0.5">
          Concrete next steps tied to observable KPIs (observational simulation, not staffing advice)
        </p>
      </div>

      <div className="divide-y divide-[#F1F5F9]">
        {items.map((item) => (
          <div
            key={`${item.owner}-${item.action}`}
            className="py-3 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-baseline text-sm"
          >
            <div className="md:col-span-2 flex items-center gap-2">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  item.priority === "High" ? "bg-[#B91C1C]" : "bg-[#B45309]"
                }`}
              />
              <span className="text-xs font-medium text-[#0F172A]">{item.priority}</span>
              <span className="text-xs text-[#64748B]">| {item.owner}</span>
            </div>
            <p className="md:col-span-6 text-[#0F172A] leading-relaxed">{item.action}</p>
            <p className="md:col-span-4 text-xs text-[#475569] md:text-right tabular-nums">
              Target KPI: {item.metric}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
