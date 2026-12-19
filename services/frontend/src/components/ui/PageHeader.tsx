import { ReactNode } from "react";
import { StatusBadge } from "./StatusBadge";

interface PageHeaderProps {
  title: string;
  subtitle: string;
  badge?: {
    tone: "success" | "warning" | "error" | "primary" | "secondary" | "neutral";
    text: string;
    dot?: boolean;
  };
  metaText?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, badge, metaText, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[#1A2433]">
            {title}
          </h2>
          {badge ? (
            <StatusBadge tone={badge.tone} dot={badge.dot}>
              {badge.text}
            </StatusBadge>
          ) : null}
          {metaText ? (
            <span className="text-[11px] font-mono text-[#525E6D]">{metaText}</span>
          ) : null}
        </div>
        <p className="text-xs text-[#525E6D] leading-relaxed">{subtitle}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}
