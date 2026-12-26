"use client";

import React, { useState } from "react";
import { ArrowUpRight, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";

// Per-day: 8 hourly actual yield % data points + 4 forecasted (dashed continuation)
const DAYS_DATA: Record<
  string,
  {
    yieldValue: string;
    delta: string;
    compliance: string;
    actual: number[];    // 8 actual hourly yield % values
    forecast: number[];  // 4 forecasted hourly yield % values (continuation)
    target: number;      // target % line
    labels: string[];    // x-axis labels (12 total)
  }
> = {
  Mon: {
    yieldValue: "₹8,45,200", delta: "+0.85%", compliance: "89%", target: 98.0,
    actual:   [95.1, 95.6, 96.0, 96.3, 96.7, 97.1, 97.4, 97.8],
    forecast: [98.1, 98.5, 98.8, 99.0],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Tue: {
    yieldValue: "₹8,72,500", delta: "+1.10%", compliance: "90%", target: 98.0,
    actual:   [95.4, 95.9, 96.4, 96.8, 97.1, 97.5, 97.8, 98.0],
    forecast: [98.2, 98.5, 98.9, 99.1],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Wed: {
    yieldValue: "₹9,10,200", delta: "+1.02%", compliance: "91%", target: 98.0,
    actual:   [95.8, 96.2, 96.6, 97.0, 97.4, 97.7, 98.0, 98.2],
    forecast: [98.4, 98.7, 99.0, 99.2],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Thu: {
    yieldValue: "₹9,34,800", delta: "+1.45%", compliance: "93%", target: 98.0,
    actual:   [96.0, 96.5, 96.9, 97.3, 97.6, 97.9, 98.2, 98.5],
    forecast: [98.6, 98.9, 99.2, 99.4],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Fri: {
    yieldValue: "₹9,62,400", delta: "+1.80%", compliance: "95%", target: 98.0,
    actual:   [96.3, 96.8, 97.2, 97.6, 97.9, 98.2, 98.5, 98.7],
    forecast: [98.9, 99.1, 99.4, 99.6],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Sat: {
    yieldValue: "₹9,88,100", delta: "+2.15%", compliance: "96%", target: 98.0,
    actual:   [96.6, 97.0, 97.4, 97.8, 98.1, 98.4, 98.6, 98.9],
    forecast: [99.0, 99.2, 99.5, 99.7],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
  Sun: {
    yieldValue: "₹10,15,000", delta: "+2.40%", compliance: "97%", target: 98.0,
    actual:   [96.9, 97.3, 97.7, 98.0, 98.3, 98.6, 98.9, 99.1],
    forecast: [99.2, 99.4, 99.6, 99.8],
    labels:   ["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"],
  },
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// SVG chart dimensions
const W = 480;
const H = 100;
const PAD = { top: 12, right: 12, bottom: 20, left: 32 };
const CHART_W = W - PAD.left - PAD.right;
const CHART_H = H - PAD.top - PAD.bottom;

// Map a yield % value → SVG Y pixel (domain: 94 → 100)
const MIN_Y = 94;
const MAX_Y = 100;
function yPx(val: number): number {
  return PAD.top + CHART_H - ((val - MIN_Y) / (MAX_Y - MIN_Y)) * CHART_H;
}
// Map a point index across the full 12-point width
function xPx(idx: number, total: number): number {
  return PAD.left + (idx / (total - 1)) * CHART_W;
}

function pointsToPath(pts: { x: number; y: number }[]): string {
  if (!pts.length) return "";
  return pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
}

export default function YieldForecastChart() {
  const [selectedDay, setSelectedDay] = useState<string>("Wed");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const d = DAYS_DATA[selectedDay] || DAYS_DATA["Wed"];
  const allValues = [...d.actual, ...d.forecast];
  const totalPts = allValues.length; // always 12

  // Build point arrays
  const actualPts = d.actual.map((v, i) => ({ x: xPx(i, totalPts), y: yPx(v), v }));
  const forecastPts = d.forecast.map((v, i) => ({
    x: xPx(d.actual.length + i, totalPts),
    y: yPx(v),
    v,
  }));
  // Connect forecast to last actual point
  const forecastChain = [actualPts[actualPts.length - 1], ...forecastPts];
  const targetY = yPx(d.target);

  // Hovered point
  const hoveredPt =
    hoveredIdx !== null
      ? hoveredIdx < actualPts.length
        ? actualPts[hoveredIdx]
        : forecastPts[hoveredIdx - actualPts.length]
      : null;

  return (
    <div className="bg-white border border-neutral-200/90 p-5 shadow-xs flex flex-col rounded-[6px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-orange-50 border border-orange-200 flex items-center justify-center text-[#ff5e14] rounded-[4px]">
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-bold text-neutral-900 uppercase tracking-wide">
            Yield Forecast
          </span>
        </div>

        {/* Day selector */}
        <div className="flex gap-0.5 bg-neutral-100 p-0.5 border border-neutral-200 rounded-[4px]">
          {DAYS.map((day) => (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={`px-2 py-0.5 text-[11px] font-semibold transition-all rounded-[3px] ${
                selectedDay === day
                  ? "bg-white text-neutral-900 shadow-xs border border-neutral-200/80"
                  : "text-neutral-700 hover:text-neutral-950"
              }`}
            >
              {day}
            </button>
          ))}
        </div>
      </div>

      {/* KPI row */}
      <div className="flex items-baseline gap-3 mb-4">
        <span className="text-2xl font-bold text-neutral-950 font-mono tabular-nums tracking-tight">
          {d.yieldValue}
        </span>
        <span className="flex items-center text-xs font-semibold text-emerald-700 font-mono">
          <ArrowUpRight className="w-3 h-3 mr-0.5" />
          {d.delta} vs prev shift
        </span>
        <span className="ml-auto text-[11px] text-neutral-700 font-medium">
          Target compliance:{" "}
          <strong className="text-neutral-950">{d.compliance}</strong>
        </span>
      </div>

      {/* SVG Line Chart */}
      <div className="relative select-none overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          style={{ minWidth: 320 }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Y-axis grid lines + labels */}
          {[94, 96, 98, 100].map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={yPx(tick)}
                y2={yPx(tick)}
                stroke="#e5e7eb"
                strokeWidth="0.8"
                strokeDasharray={tick === d.target ? "3 3" : undefined}
              />
              <text
                x={PAD.left - 4}
                y={yPx(tick) + 3}
                textAnchor="end"
                fontSize="7"
                fill="#52525b"
                fontFamily="monospace"
                fontWeight="600"
              >
                {tick}%
              </text>
            </g>
          ))}

          {/* Target line label */}
          <text
            x={W - PAD.right + 2}
            y={targetY + 3}
            fontSize="6.5"
            fill="#ff5e14"
            fontFamily="monospace"
            fontWeight="bold"
          >
            TGT
          </text>

          {/* Target line */}
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={targetY}
            y2={targetY}
            stroke="#ff5e14"
            strokeWidth="0.8"
            strokeDasharray="4 2"
            opacity="0.5"
          />

          {/* Forecast area fill */}
          <defs>
            <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff5e14" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#ff5e14" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Actual area */}
          <path
            d={
              pointsToPath(actualPts) +
              ` L${actualPts[actualPts.length - 1].x.toFixed(1)},${(PAD.top + CHART_H).toFixed(1)} L${actualPts[0].x.toFixed(1)},${(PAD.top + CHART_H).toFixed(1)} Z`
            }
            fill="url(#actualGrad)"
          />

          {/* Forecast area */}
          <path
            d={
              pointsToPath(forecastChain) +
              ` L${forecastChain[forecastChain.length - 1].x.toFixed(1)},${(PAD.top + CHART_H).toFixed(1)} L${forecastChain[0].x.toFixed(1)},${(PAD.top + CHART_H).toFixed(1)} Z`
            }
            fill="url(#forecastGrad)"
          />

          {/* Actual line */}
          <path
            d={pointsToPath(actualPts)}
            fill="none"
            stroke="#16a34a"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Forecast line (dashed) */}
          <path
            d={pointsToPath(forecastChain)}
            fill="none"
            stroke="#ff5e14"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity="0.8"
          />

          {/* Actual dots */}
          {actualPts.map((pt, i) => (
            <circle
              key={`a-${i}`}
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === i ? 4 : 2.5}
              fill="#16a34a"
              stroke="white"
              strokeWidth="1"
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(i)}
            />
          ))}

          {/* Forecast dots */}
          {forecastPts.map((pt, i) => (
            <circle
              key={`f-${i}`}
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === d.actual.length + i ? 4 : 2}
              fill="#ff5e14"
              stroke="white"
              strokeWidth="1"
              opacity="0.85"
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(d.actual.length + i)}
            />
          ))}

          {/* Hover tooltip */}
          {hoveredPt && hoveredIdx !== null && (
            <motion.g
              key={hoveredIdx}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <rect
                x={Math.min(hoveredPt.x - 20, W - PAD.right - 56)}
                y={hoveredPt.y - 22}
                width={52}
                height={16}
                fill="#171717"
                rx={2}
              />
              <text
                x={Math.min(hoveredPt.x - 20, W - PAD.right - 56) + 26}
                y={hoveredPt.y - 10}
                textAnchor="middle"
                fontSize="7.5"
                fill="white"
                fontFamily="monospace"
                fontWeight="bold"
              >
                {hoveredPt.v.toFixed(1)}%  {hoveredIdx < d.actual.length ? "actual" : "forecast"}
              </text>
            </motion.g>
          )}

          {/* X-axis labels – show 4 evenly spaced */}
          {[0, 3, 7, 11].map((idx) => (
            <text
              key={idx}
              x={xPx(idx, 12)}
              y={H - 4}
              textAnchor="middle"
              fontSize="6.5"
              fill="#52525b"
              fontFamily="monospace"
              fontWeight="600"
            >
              {d.labels[idx]}
            </text>
          ))}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 text-[11px] text-neutral-700 font-medium">
        <span className="flex items-center gap-1.5">
          <span className="w-5 h-[2px] bg-emerald-600 inline-block" />
          Actual yield
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed border-[#ff5e14] inline-block" />
          Forecast
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t border-dashed border-neutral-400 inline-block" />
          98% target
        </span>
      </div>
    </div>
  );
}
