import { useState } from "react";
import { formatInr } from "../../services/api";
import { DEMO_7D_SERIES } from "../../services/demoData";
import { VolumePoint } from "../../types/kuberpay";
import { StatusBadge } from "../ui/StatusBadge";
import { Tabs } from "../ui/Tabs";

interface PaymentVolumeChartProps {
  data: VolumePoint[];
  hasLiveData: boolean;
}

type RangeTab = "intraday" | "7d";

export function PaymentVolumeChart({ data, hasLiveData }: PaymentVolumeChartProps) {
  const [range, setRange] = useState<RangeTab>("intraday");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = range === "intraday" ? data : DEMO_7D_SERIES;

  const width = 660;
  const height = 230;
  const padLeft = 56;
  const padRight = 22;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...series.map((d) => d.volumeInr), 10000);
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const points = series.map((d, idx) => {
    const x = padLeft + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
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
  const totalSeriesVolume = series.reduce((acc, p) => acc + p.volumeInr, 0);

  return (
    <div className="kp-card p-5 flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[#1A2433]">Money Paid Over Time</h3>
            <StatusBadge tone={hasLiveData && range === "intraday" ? "primary" : "neutral"}>
              {hasLiveData && range === "intraday" ? "LIVE + DEMO" : "DEMO EXAMPLES"}
            </StatusBadge>
          </div>
          <p className="text-xs text-[#525E6D] mt-0.5">
            Total in view:{" "}
            <span className="font-mono font-semibold text-[#1A2433]">
              {formatInr(totalSeriesVolume)}
            </span>
          </p>
        </div>

        <Tabs
          value={range}
          onChange={(next) => {
            setRange(next);
            setHoveredIdx(null);
          }}
          items={[
            { key: "intraday", label: "Today" },
            { key: "7d", label: "This Week" },
          ]}
        />
      </div>

      {/* Legend + Active Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#D0C4B6]/70 bg-[#F0E4D2]/30 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[#525E6D]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#88A5C3]" />
            Money Paid (INR)
          </span>
          {hasLiveData && range === "intraday" ? (
            <span className="inline-flex items-center gap-1.5 text-[#525E6D]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#27845D]" />
              Your Live Payments
            </span>
          ) : null}
        </div>
        {activePoint ? (
          <div className="font-mono text-[11px] text-[#1A2433] tabular-nums">
            <span className="text-[#525E6D] mr-2">{activePoint.label}</span>
            <span className="font-semibold">{formatInr(activePoint.volumeInr)}</span>
            <span className="text-[#525E6D] ml-2">
              · {activePoint.txCount} payments ({activePoint.failedCount} failed)
            </span>
          </div>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[380px]"
          role="img"
          aria-label="Payment volume trend chart"
        >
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

          {areaPath ? <path d={areaPath} fill="#AACDDC" fillOpacity={0.34} /> : null}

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

          {points.map((pt, idx) => {
            const isHovered = hoveredIdx === idx;
            const isLiveBucket = pt.label === "Live";
            return (
              <g
                key={pt.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect x={pt.x - 20} y={padTop} width={40} height={plotH + 24} fill="transparent" />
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
                  r={isHovered ? 5.5 : 3.5}
                  fill={isLiveBucket ? "#27845D" : "#FFFFFF"}
                  stroke={isLiveBucket ? "#27845D" : "#88A5C3"}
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
