import { ReactNode } from "react";

type BadgeTone =
  | "success"
  | "warning"
  | "error"
  | "primary"
  | "secondary"
  | "neutral";

interface StatusBadgeProps {
  tone: BadgeTone;
  children: ReactNode;
  dot?: boolean;
  mono?: boolean;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "bg-[#27845D]/10 text-[#27845D] border-[#27845D]/30",
  warning: "bg-[#C58B3C]/12 text-[#966522] border-[#C58B3C]/35",
  error: "bg-[#C65B55]/10 text-[#B04540] border-[#C65B55]/30",
  primary: "bg-[#88A5C3]/16 text-[#1C2E40] border-[#88A5C3]/45",
  secondary: "bg-[#AACDDC]/28 text-[#1C2E40] border-[#88A5C3]/40",
  neutral: "bg-[#F0E4D2]/65 text-[#525E6D] border-[#D0C4B6]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  success: "bg-[#27845D]",
  warning: "bg-[#C58B3C]",
  error: "bg-[#C65B55]",
  primary: "bg-[#88A5C3]",
  secondary: "bg-[#AACDDC]",
  neutral: "bg-[#D0C4B6]",
};

export function StatusBadge({ tone, children, dot = false, mono = false }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${
        mono ? "font-mono" : ""
      } ${TONE_CLASSES[tone]}`}
    >
      {dot ? <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} /> : null}
      {children}
    </span>
  );
}
