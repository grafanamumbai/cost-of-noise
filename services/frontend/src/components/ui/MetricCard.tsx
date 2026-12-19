import { ReactNode } from "react";
import { StatusBadge } from "./StatusBadge";

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon?: ReactNode;
  badge?: {
    tone: "success" | "warning" | "error" | "primary" | "secondary" | "neutral";
    text: string;
  };
  mono?: boolean;
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  badge,
  mono = true,
}: MetricCardProps) {
  return (
    <div className="bg-white border border-[#D0C4B6] rounded-lg p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[#88A5C3]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D]">
          {label}
        </span>
        {icon ? (
          <div className="h-7 w-7 rounded-md bg-[#F0E4D2]/70 border border-[#D0C4B6]/80 flex items-center justify-center text-[#1C2E40] shrink-0">
            {icon}
          </div>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span
          className={`text-xl font-semibold tracking-tight text-[#1A2433] ${
            mono ? "font-mono tabular-nums" : ""
          }`}
        >
          {value}
        </span>
        {badge ? <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge> : null}
      </div>

      {sublabel ? <p className="text-xs text-[#525E6D] leading-snug">{sublabel}</p> : null}
    </div>
  );
}
