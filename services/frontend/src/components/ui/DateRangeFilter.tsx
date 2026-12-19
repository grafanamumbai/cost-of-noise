import { Calendar } from "lucide-react";
import { DateRangePreset } from "../../types/kuberpay";
import { Dropdown, DropdownOption } from "./Dropdown";

interface DateRangeFilterProps {
  preset: DateRangePreset;
  onPresetChange: (p: DateRangePreset) => void;
  fromDate: string;
  toDate: string;
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
}

const PRESET_OPTIONS: Array<DropdownOption<DateRangePreset>> = [
  { value: "all", label: "All Dates" },
  { value: "15m", label: "Last 15 mins" },
  { value: "1h", label: "Last 1 hour" },
  { value: "today", label: "Today" },
  { value: "custom", label: "Pick Dates" },
];

export function DateRangeFilter({
  preset,
  onPresetChange,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
}: DateRangeFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5">
        <Calendar className="h-3.5 w-3.5 text-[#88A5C3] shrink-0" />
        <Dropdown
          value={preset}
          options={PRESET_OPTIONS}
          onChange={onPresetChange}
          ariaLabel="Filter by date range"
          className="min-w-[132px]"
        />
      </div>

      {preset === "custom" ? (
        <div className="flex flex-wrap items-center gap-1.5 animate-kp-fade">
          <input
            type="datetime-local"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            aria-label="From date and time"
            className="rounded-md border border-[#D0C4B6] bg-white px-2 py-1 text-[11px] font-mono text-[#1A2433] focus:outline-none focus:border-[#88A5C3]"
          />
          <span className="text-[11px] text-[#525E6D]">to</span>
          <input
            type="datetime-local"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            aria-label="To date and time"
            className="rounded-md border border-[#D0C4B6] bg-white px-2 py-1 text-[11px] font-mono text-[#1A2433] focus:outline-none focus:border-[#88A5C3]"
          />
        </div>
      ) : null}
    </div>
  );
}
