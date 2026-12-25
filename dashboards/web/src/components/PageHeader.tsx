import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  meta: string;
  rightControl?: ReactNode;
}

export function PageHeader({ title, meta, rightControl }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[rgba(15,23,42,0.08)]">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A] tracking-tight">{title}</h2>
        <p className="text-xs text-[#64748B] mt-0.5">{meta}</p>
      </div>
      {rightControl && <div className="shrink-0">{rightControl}</div>}
    </div>
  );
}
