import type { ReactNode } from "react";

interface SectionPanelProps {
  title: string;
  description?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
}

export function SectionPanel({ title, description, rightSlot, children }: SectionPanelProps) {
  return (
    <section className="bg-white border border-[#DDE3EA] rounded-md p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
          {description && <p className="text-xs text-[#64748B] mt-0.5">{description}</p>}
        </div>
        {rightSlot && <div>{rightSlot}</div>}
      </div>
      {children}
    </section>
  );
}
