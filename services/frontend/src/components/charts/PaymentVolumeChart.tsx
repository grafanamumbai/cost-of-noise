import { useState } from "react";
import { formatInr } from "../../services/api";
import { VolumePoint } from "../../types/kuberpay";

interface PaymentVolumeChartProps {
  data: VolumePoint[];
  hasLiveData: boolean;
}

export function PaymentVolumeChart({ data, hasLiveData }: PaymentVolumeChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...data.map((d) => d.volumeInr), 10000);
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const points = data.map((d, idx) => {
    const x = padLeft + (data.length === 1 ? plotW / 2 : (idx / (data.length - 1)) * plotW);
    const y = padTop + plotH - (d.volumeInr / maxVal) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="bg-white border border-[#D0C4B6] rounded-lg p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#1A2433]">Payment Clearing Volume (INR)</h3>
          <p className="text-xs text-[#525E6D] mt-0.5">
            {hasLiveData
              ? "Demo session baseline paired with live POST /api/pay bucket"
              : "Demo session baseline — submit live payments to append live clearing volume"}
          </p>
        </div>
        {activePoint ? (
          <div className="text-right">
            <div className="text-xs font-mono font-semibold text-[#1A2433] tabular-nums">
              {formatInr(activePoint.volumeInr)}
            </div>
            <div className="text-[11px] text-[#525E6D]">
              {activePoint.label} · {activePoint.txCount} tx ({activePoint.failedCount} failed)
            </div>
          </div>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[420px]"
          role="img"
          aria-label="Payment volume chart"
        >
          {/* Horizontal grid lines */}
          {yTicks.map((ratio) => {
            const y = padTop + plotH - ratio * plotH;
            const val = Math.round((maxVal * ratio) / 1000);
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#D0C4B6"
                  strokeOpacity={0.55}
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#525E6D] text-[10px] font-mono"
                >
                  ₹{val}k
                </text>
              </g>
            );
          })}

          {/* Area Fill */}
          {areaPath ? <path d={areaPath} fill="#AACDDC" fillOpacity={0.32} /> : null}

          {/* Primary Line */}
          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke="#88A5C3"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {/* Interactive Data Points */}
          {points.map((pt, idx) => {
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={pt.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={pt.x - 18}
                  y={padTop}
                  width={36}
                  height={plotH + 22}
                  fill="transparent"
                />
                {isHovered ? (
                  <line
                    x1={pt.x}
                    y1={padTop}
                    x2={pt.x}
                    y2={padTop + plotH}
                    stroke="#88A5C3"
                    strokeDasharray="2 2"
                  />
                ) : null}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5 : 3.5}
                  fill={pt.label === "Live" ? "#27845D" : "#FFFFFF"}
                  stroke={pt.label === "Live" ? "#27845D" : "#88A5C3"}
                  strokeWidth={2}
                />
                <text
                  x={pt.x}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-[#525E6D] text-[10px] font-mono"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
