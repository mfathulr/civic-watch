import type { ReactNode } from "react";

interface SectionPanelProps {
  title: string;
  question?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionPanel({
  title,
  question,
  rightSlot,
  children,
  className = "",
}: SectionPanelProps) {
  return (
    <section
      className={`bg-[var(--cw-surface)] border border-[var(--cw-border)] rounded-xl p-5 sm:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="max-w-2xl">
          <h2 className="text-[15px] font-semibold text-[var(--cw-ink-primary)] leading-snug">
            {title}
          </h2>
          {question && (
            <p className="text-xs text-[var(--cw-ink-muted)] mt-1 leading-relaxed">{question}</p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      {children}
    </section>
  );
}
