import { useState } from "react";
import { CORRIDOR_OPTIONS, formatInr } from "../../services/api";
import { TransactionRecord } from "../../types/kuberpay";

interface DistributionChartProps {
  transactions: TransactionRecord[];
}

const CORRIDOR_COLORS: Record<string, string> = {
  upi_collect: "#88A5C3",
  upi_qr: "#AACDDC",
  imps: "#D0C4B6",
  card_3ds: "#C58B3C",
};

export function DistributionChart({ transactions }: DistributionChartProps) {
  const [hoveredCorridor, setHoveredCorridor] = useState<string | null>(null);
  const totalCount = Math.max(transactions.length, 1);

  const byCorridor = CORRIDOR_OPTIONS.map((opt) => {
    const items = transactions.filter((t) => t.corridor === opt.id);
    const amount = items.reduce((s, t) => s + t.charged_inr, 0);
    const pct = transactions.length > 0 ? Math.round((items.length / totalCount) * 100) : 0;
    return {
      ...opt,
      count: items.length,
      amount,
      pct,
      color: CORRIDOR_COLORS[opt.id] ?? "#88A5C3",
    };
  });

  const okCount = transactions.filter((t) => t.paymentStatus === "success").length;
  const varianceCount = transactions.filter((t) => t.paymentStatus === "variance").length;
  const failedCount = transactions.filter((t) => t.paymentStatus === "failed").length;
  const pendingCount = transactions.filter((t) => t.paymentStatus === "pending").length;

  return (
    <div className="kp-card p-5 flex flex-col justify-between gap-4 h-full">
      <div>
        <h3 className="text-sm font-semibold text-[#1A2433]">How Customers Paid</h3>
        <p className="text-xs text-[#525E6D] mt-0.5">
          Breakdown by UPI Request, UPI QR, Bank Transfer, and Card
        </p>
      </div>

      {/* Stacked Rail Bar */}
      <div>
        <div className="h-3.5 w-full rounded bg-[#F0E4D2] overflow-hidden flex border border-[#D0C4B6]/70">
          {byCorridor.map((item) =>
            item.count > 0 ? (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredCorridor(item.id)}
                onMouseLeave={() => setHoveredCorridor(null)}
                style={{
                  width: `${item.pct}%`,
                  backgroundColor: item.color,
                  opacity: hoveredCorridor && hoveredCorridor !== item.id ? 0.45 : 1,
                }}
                title={`${item.label}: ${item.count} tx (${item.pct}%)`}
                className="h-full transition-all duration-150 cursor-pointer"
              />
            ) : null
          )}
        </div>

        <div className="mt-3.5 space-y-1.5">
          {byCorridor.map((item) => {
            const active = hoveredCorridor === item.id;
            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredCorridor(item.id)}
                onMouseLeave={() => setHoveredCorridor(null)}
                className={`flex items-center justify-between text-xs px-2 py-1.5 rounded transition-colors cursor-default ${
                  active ? "bg-[#F0E4D2]/60" : ""
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-xs border border-[#D0C4B6]/60"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-medium text-[#1A2433]">{item.label}</span>
                  <span className="text-[#525E6D] font-mono">({item.count})</span>
                </div>
                <div className="font-mono tabular-nums text-[#1A2433]">
                  {formatInr(item.amount)}{" "}
                  <span className="text-[#525E6D] ml-1">{item.pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Outcome Split */}
      <div className="pt-3 border-t border-[#D0C4B6]/70 grid grid-cols-4 gap-2 text-center">
        <div className="rounded bg-[#27845D]/10 px-2 py-1.5 border border-[#27845D]/20">
          <div className="text-[10px] uppercase tracking-wide text-[#27845D] font-semibold">
            Paid
          </div>
          <div className="font-mono text-sm font-semibold text-[#1A2433]">{okCount}</div>
        </div>
        <div className="rounded bg-[#C58B3C]/12 px-2 py-1.5 border border-[#C58B3C]/25">
          <div className="text-[10px] uppercase tracking-wide text-[#966522] font-semibold">
            Mismatch
          </div>
          <div className="font-mono text-sm font-semibold text-[#1A2433]">{varianceCount}</div>
        </div>
        <div className="rounded bg-[#C65B55]/10 px-2 py-1.5 border border-[#C65B55]/25">
          <div className="text-[10px] uppercase tracking-wide text-[#B04540] font-semibold">
            Failed
          </div>
          <div className="font-mono text-sm font-semibold text-[#1A2433]">{failedCount}</div>
        </div>
        <div className="rounded bg-[#AACDDC]/25 px-2 py-1.5 border border-[#88A5C3]/30">
          <div className="text-[10px] uppercase tracking-wide text-[#1C2E40] font-semibold">
            Waiting
          </div>
          <div className="font-mono text-sm font-semibold text-[#1A2433]">{pendingCount}</div>
        </div>
      </div>
    </div>
  );
}
