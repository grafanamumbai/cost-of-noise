import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface DropdownProps<T extends string> {
  value: T;
  options: Array<DropdownOption<T>>;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "md";
}

export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className = "",
  size = "sm",
}: DropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const activeOption = options.find((o) => o.value === value) ?? options[0];
  const padClass = size === "md" ? "px-3 py-2 text-sm" : "px-2.5 py-1.5 text-xs";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={`kp-press w-full flex items-center justify-between gap-2 rounded-md border bg-white text-[#1A2433] transition ${
          open ? "border-[#88A5C3] ring-2 ring-[#AACDDC]/40" : "border-[#D0C4B6] hover:border-[#88A5C3]"
        } ${padClass}`}
      >
        <span className="truncate font-medium">{activeOption?.label ?? value}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#525E6D] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="animate-kp-pop absolute left-0 right-0 min-w-[170px] mt-1.5 rounded-md border border-[#D0C4B6] bg-white shadow-md z-40 py-1 max-h-60 overflow-y-auto"
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                  selected
                    ? "bg-[#AACDDC]/25 text-[#1A2433] font-semibold"
                    : "text-[#1A2433] hover:bg-[#F0E4D2]/50"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.label}</div>
                  {opt.hint ? (
                    <div className="text-[10px] text-[#525E6D] truncate">{opt.hint}</div>
                  ) : null}
                </div>
                {selected ? <Check className="h-3.5 w-3.5 text-[#88A5C3] shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
