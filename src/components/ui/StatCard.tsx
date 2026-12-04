import type { ReactNode } from "react";

type StatTone = "slate" | "orange" | "emerald" | "amber" | "purple" | "blue";

const CARD_TONE: Record<StatTone, string> = {
  slate: "border-slate-200/90 bg-white",
  orange:
    "border-orange-200/90 bg-gradient-to-br from-orange-50/90 via-white to-white",
  emerald:
    "border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-white",
  amber:
    "border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-white",
  purple:
    "border-purple-200/90 bg-gradient-to-br from-purple-50/90 via-white to-white",
  blue: "border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-white",
};

const TOP_ACCENT: Record<StatTone, string> = {
  slate: "border-t-slate-400",
  orange: "border-t-orange-500",
  emerald: "border-t-emerald-500",
  amber: "border-t-amber-500",
  purple: "border-t-purple-600",
  blue: "border-t-blue-500",
};

const ICON_TONE: Record<StatTone, string> = {
  slate: "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80",
  orange: "bg-orange-100 text-orange-600 ring-1 ring-orange-200/80",
  emerald: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200/80",
  amber: "bg-amber-100 text-amber-700 ring-1 ring-amber-200/80",
  purple: "bg-purple-100 text-purple-600 ring-1 ring-purple-200/80",
  blue: "bg-blue-100 text-blue-600 ring-1 ring-blue-200/80",
};

const VALUE_TONE: Record<StatTone, string> = {
  slate: "text-slate-900",
  orange: "text-orange-600",
  emerald: "text-emerald-700",
  amber: "text-amber-700",
  purple: "text-purple-700",
  blue: "text-blue-700",
};

export default function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = "slate",
  className = "",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: ReactNode;
  tone?: StatTone;
  className?: string;
}) {
  return (
    <div
      className={`animate-fade-up rounded-2xl border border-t-[3px] px-3.5 py-3 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:px-5 sm:py-4 ${CARD_TONE[tone]} ${TOP_ACCENT[tone]} ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-[11px]">
            {label}
          </p>
          <p
            className={`mt-1 truncate text-lg font-black tracking-tight tabular-nums sm:mt-1.5 sm:text-2xl lg:text-[26px] lg:leading-tight ${VALUE_TONE[tone]}`}
          >
            {value}
          </p>
          {subtext && (
            <p className="mt-1 truncate text-[11px] font-medium text-slate-500 sm:text-xs">
              {subtext}
            </p>
          )}
        </div>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${ICON_TONE[tone]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
