import { ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight } from "lucide-react";
import { formatInr } from "../../services/api";
import { SortDirection, SortField, TransactionRecord } from "../../types/kuberpay";
import { StatusBadge } from "../ui/StatusBadge";

interface TransactionTableProps {
  rows: TransactionRecord[];
  compact?: boolean;
  showTier?: boolean;
  showSettled?: boolean;
  sortField?: SortField;
  sortDirection?: SortDirection;
  onSortChange?: (field: SortField) => void;
  onSelectRow: (tx: TransactionRecord) => void;
}

export function TransactionTable({
  rows,
  compact = false,
  showTier = true,
  showSettled = false,
  sortField,
  sortDirection,
  onSortChange,
  onSelectRow,
}: TransactionTableProps) {
  const cellPad = compact ? "py-2" : "py-3";

  const renderSortIcon = (field: SortField) => {
    if (!onSortChange) return null;
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 text-[#525E6D]/60" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#88A5C3]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#88A5C3]" />
    );
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-[#D0C4B6] bg-[#F0E4D2]/40 text-[#525E6D] uppercase tracking-wider text-[11px]">
            <th className={`${cellPad} pl-4 pr-3 font-semibold`}>Payment ID</th>
            <th className={`${cellPad} px-3 font-semibold`}>Shop &amp; Customer</th>
            <th className={`${cellPad} px-3 font-semibold`}>Paid Via</th>
            {showTier ? <th className={`${cellPad} px-3 font-semibold`}>Shop Size</th> : null}
            <th className={`${cellPad} px-3 font-semibold text-right`}>
              {onSortChange ? (
                <button
                  type="button"
                  onClick={() => onSortChange("charged_inr")}
                  className="inline-flex items-center gap-1 hover:text-[#1A2433] uppercase"
                >
                  Paid {renderSortIcon("charged_inr")}
                </button>
              ) : (
                "Paid"
              )}
            </th>
            {showSettled ? (
              <th className={`${cellPad} px-3 font-semibold text-right`}>Saved</th>
            ) : null}
            <th className={`${cellPad} px-3 font-semibold`}>
              {onSortChange ? (
                <button
                  type="button"
                  onClick={() => onSortChange("paymentStatus")}
                  className="inline-flex items-center gap-1 hover:text-[#1A2433] uppercase"
                >
                  Result {renderSortIcon("paymentStatus")}
                </button>
              ) : (
                "Result"
              )}
            </th>
            <th className={`${cellPad} px-3 font-semibold text-right`}>
              {onSortChange ? (
                <button
                  type="button"
                  onClick={() => onSortChange("durationMs")}
                  className="inline-flex items-center gap-1 hover:text-[#1A2433] uppercase"
                >
                  Speed {renderSortIcon("durationMs")}
                </button>
              ) : (
                "Speed"
              )}
            </th>
            <th className={`${cellPad} pl-3 pr-4 font-semibold text-right`}>
              {onSortChange ? (
                <button
                  type="button"
                  onClick={() => onSortChange("timestamp")}
                  className="inline-flex items-center gap-1 hover:text-[#1A2433] uppercase"
                >
                  Time {renderSortIcon("timestamp")}
                </button>
              ) : (
                "Time"
              )}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#D0C4B6]/60 bg-white">
          {rows.map((row) => {
            const statusTone =
              row.paymentStatus === "success"
                ? "success"
                : row.paymentStatus === "variance"
                  ? "warning"
                  : row.paymentStatus === "pending"
                    ? "secondary"
                    : "error";

            const statusLabel =
              row.paymentStatus === "success"
                ? "PAID OK"
                : row.paymentStatus === "variance"
                  ? "MISMATCH"
                  : row.paymentStatus === "pending"
                    ? "WAITING"
                    : `FAIL (${row.statusCode || "ERR"})`;

            return (
              <tr
                key={row.id}
                onClick={() => onSelectRow(row)}
                className="hover:bg-[#AACDDC]/15 transition-colors cursor-pointer group"
              >
                <td className={`${cellPad} pl-4 pr-3 font-mono text-[#1A2433] whitespace-nowrap`}>
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium group-hover:text-[#1C2E40]">{row.txId}</span>
                    <span
                      className={`text-[9px] px-1 py-0.2 rounded border ${
                        row.source === "live"
                          ? "bg-[#88A5C3]/18 border-[#88A5C3]/40 text-[#1C2E40]"
                          : "bg-[#F0E4D2]/60 border-[#D0C4B6] text-[#525E6D]"
                      }`}
                    >
                      {row.source.toUpperCase()}
                    </span>
                    <ArrowUpRight className="h-3 w-3 text-[#88A5C3] opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </td>
                <td className={`${cellPad} px-3`}>
                  <div className="font-medium text-[#1A2433]">{row.merchant}</div>
                  <div className="text-[11px] font-mono text-[#525E6D]">{row.user_id}</div>
                </td>
                <td className={`${cellPad} px-3 font-mono text-[#1A2433] whitespace-nowrap`}>
                  {row.corridor}
                </td>
                {showTier ? (
                  <td className={`${cellPad} px-3 capitalize text-[#525E6D]`}>
                    {row.merchant_tier}
                  </td>
                ) : null}
                <td
                  className={`${cellPad} px-3 font-mono font-semibold tabular-nums text-right text-[#1A2433] whitespace-nowrap`}
                >
                  {formatInr(row.charged_inr)}
                </td>
                {showSettled ? (
                  <td
                    className={`${cellPad} px-3 font-mono font-semibold tabular-nums text-right whitespace-nowrap ${
                      row.paymentStatus === "variance"
                        ? "text-[#C58B3C]"
                        : row.settled_inr !== null
                          ? "text-[#27845D]"
                          : "text-[#525E6D]"
                    }`}
                  >
                    {row.settled_inr !== null ? formatInr(row.settled_inr) : "—"}
                  </td>
                ) : null}
                <td className={`${cellPad} px-3`}>
                  <StatusBadge tone={statusTone} dot mono>
                    {statusLabel}
                  </StatusBadge>
                </td>
                <td
                  className={`${cellPad} px-3 font-mono tabular-nums text-right text-[#525E6D] whitespace-nowrap`}
                >
                  {row.durationMs} ms
                </td>
                <td
                  className={`${cellPad} pl-3 pr-4 font-mono tabular-nums text-right text-[#525E6D] whitespace-nowrap`}
                >
                  {row.timestamp}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
