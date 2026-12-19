import { ReactNode } from "react";

export interface TabItem<T extends string> {
  key: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

interface TabsProps<T extends string> {
  items: Array<TabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, className = "" }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 rounded-md border border-[#D0C4B6] bg-[#F0E4D2]/55 p-1 ${className}`}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={`kp-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition ${
              active
                ? "bg-white text-[#1A2433] border border-[#D0C4B6] shadow-2xs"
                : "text-[#525E6D] border border-transparent hover:text-[#1A2433]"
            }`}
          >
            {item.icon ? (
              <span className={active ? "text-[#88A5C3]" : "text-[#525E6D]"}>{item.icon}</span>
            ) : null}
            <span>{item.label}</span>
            {item.badge !== undefined ? (
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                  active ? "bg-[#AACDDC]/35 text-[#1C2E40]" : "bg-[#D0C4B6]/45 text-[#525E6D]"
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
