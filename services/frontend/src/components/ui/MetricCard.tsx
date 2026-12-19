import { ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import { AnimatedValue } from "./AnimatedValue";
import { StatusBadge } from "./StatusBadge";
import { Tooltip } from "./Tooltip";

interface MetricCardProps {
  label: string;
  value?: string;
  numericValue?: number;
  formatValue?: (n: number) => string;
  sublabel?: string;
  icon?: ReactNode;
  badge?: {
    tone: "success" | "warning" | "error" | "primary" | "secondary" | "neutral";
    text: string;
    dot?: boolean;
  };
  tooltip?: string;
  featured?: boolean;
  mono?: boolean;
}

export function MetricCard({
  label,
  value,
  numericValue,
  formatValue,
  sublabel,
  icon,
  badge,
  tooltip,
  featured = false,
  mono = true,
}: MetricCardProps) {
  return (
    <div
      className={`kp-card kp-card-interactive p-4 flex flex-col justify-between gap-3 ${
        featured ? "border-[#88A5C3]/75 bg-white" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#525E6D] truncate">
            {label}
          </span>
          {tooltip ? (
            <Tooltip content={tooltip}>
              <HelpCircle className="h-3 w-3 text-[#88A5C3] shrink-0" />
            </Tooltip>
          ) : null}
        </div>
        {icon ? (
          <div
            className={`h-7 w-7 rounded-md border flex items-center justify-center shrink-0 ${
              featured
                ? "bg-[#AACDDC]/30 border-[#88A5C3]/50 text-[#1C2E40]"
                : "bg-[#F0E4D2]/70 border-[#D0C4B6]/80 text-[#1C2E40]"
            }`}
          >
            {icon}
          </div>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span
          className={`${
            featured ? "text-2xl" : "text-xl"
          } font-semibold tracking-tight text-[#1A2433] ${
            mono ? "font-mono tabular-nums" : ""
          }`}
        >
          {numericValue !== undefined && formatValue ? (
            <AnimatedValue value={numericValue} format={formatValue} />
          ) : (
            value
          )}
        </span>
        {badge ? (
          <StatusBadge tone={badge.tone} dot={badge.dot}>
            {badge.text}
          </StatusBadge>
        ) : null}
      </div>

      {sublabel ? <p className="text-xs text-[#525E6D] leading-snug">{sublabel}</p> : null}
    </div>
  );
}
