import type { ReactNode } from "react";

interface StoryHeaderProps {
  chapter: string;
  headline: string;
  context: string;
  rightControl?: ReactNode;
}

export function StoryHeader({ chapter, headline, context, rightControl }: StoryHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-2 border-b border-[rgba(15,23,42,0.08)]">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-[#1D4ED8]">{chapter}</p>
        <h2 className="mt-1 text-xl sm:text-2xl font-medium text-[#0F172A] tracking-tight leading-snug">
          {headline}
        </h2>
        <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">{context}</p>
      </div>
      {rightControl && <div className="shrink-0">{rightControl}</div>}
    </div>
  );
}
