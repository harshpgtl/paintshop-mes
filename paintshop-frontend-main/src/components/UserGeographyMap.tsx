"use client";

import React, { useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { INDIA_STATES } from "@/data/indiaMapData";

interface BranchInfo {
  name: string;
  rate: number;
  passRate: number;
}

interface FacilityData {
  id: string;
  name: string;
  state: string;
  stateId: string;
  // Exact Mercator SVG coords in Simplemaps viewBox (0 0 1000 1000)
  cx: number;
  cy: number;
  // Leader label offset so close cities (Noida/Bhiwadi, Pune/Supa) never collide
  lx: number;
  ly: number;
  anchor: "start" | "end";
  activeRate: number;
  yieldDelta: number;
  passRate: number;
  branches: BranchInfo[];
}

const INDIA_FACILITIES: FacilityData[] = [
  {
    id: "noida",
    name: "Noida",
    state: "Uttar Pradesh",
    stateId: "INUP",
    cx: 351.9,
    cy: 324.5,
    lx: 404,
    ly: 300,
    anchor: "start",
    activeRate: 212,
    yieldDelta: 1.2,
    passRate: 98.6,
    branches: [
      { name: "NGM", rate: 114, passRate: 98.4 },
      { name: "PGTL", rate: 98, passRate: 98.7 },
    ],
  },
  {
    id: "bhiwadi",
    name: "Bhiwadi",
    state: "Rajasthan",
    stateId: "INRJ",
    cx: 337.4,
    cy: 334.6,
    lx: 280,
    ly: 362,
    anchor: "end",
    activeRate: 235,
    yieldDelta: 1.5,
    passRate: 98.8,
    branches: [
      { name: "NGM", rate: 128, passRate: 98.9 },
      { name: "PGTL", rate: 107, passRate: 98.6 },
    ],
  },
  {
    id: "supa",
    name: "Supa",
    state: "Ahmednagar, MH",
    stateId: "INMH",
    cx: 273.1,
    cy: 610.5,
    lx: 326,
    ly: 586,
    anchor: "start",
    activeRate: 168,
    yieldDelta: 0.8,
    passRate: 98.2,
    branches: [
      { name: "NGM", rate: 86, passRate: 98.1 },
      { name: "PGTL", rate: 82, passRate: 98.3 },
    ],
  },
  {
    id: "pune",
    name: "Pune",
    state: "Maharashtra",
    stateId: "INMH",
    cx: 255.1,
    cy: 623.9,
    lx: 204,
    ly: 646,
    anchor: "end",
    activeRate: 268,
    yieldDelta: 1.9,
    passRate: 99.1,
    branches: [
      { name: "NGM", rate: 146, passRate: 99.2 },
      { name: "PGTL", rate: 122, passRate: 99.0 },
    ],
  },
];

const ACTIVE_STATE_IDS = new Set(["INUP", "INRJ", "INMH"]);

export default function UserGeographyMap() {
  const [selectedFacility, setSelectedFacility] = useState<string>("noida");

  const fac =
    INDIA_FACILITIES.find((f) => f.id === selectedFacility) || INDIA_FACILITIES[0];

  const totalProduction = INDIA_FACILITIES.reduce((a, f) => a + f.activeRate, 0);
  const avgYieldDelta = +(
    INDIA_FACILITIES.reduce((a, f) => a + f.yieldDelta, 0) / INDIA_FACILITIES.length
  ).toFixed(1);
  const avgPassRate = +(
    INDIA_FACILITIES.reduce((a, f) => a + f.passRate, 0) / INDIA_FACILITIES.length
  ).toFixed(1);

  return (
    <div className="bg-white border border-neutral-200/90 p-5 shadow-xs flex flex-col justify-between rounded-[6px] h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold text-neutral-900 uppercase tracking-tight">
          Facility Distribution (India)
        </span>
        <div className="flex gap-1">
          {INDIA_FACILITIES.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedFacility(f.id)}
              className={`px-2 py-0.5 text-[10px] font-bold uppercase border rounded-[3px] transition-all ${
                selectedFacility === f.id
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content: State-outlined India Map + Facility Branches */}
      <div className="flex flex-col sm:flex-row gap-4 flex-1 items-stretch">
        {/* India Map with all 36 State Outlines */}
        <div className="relative w-full sm:w-[230px] shrink-0 bg-neutral-50/80 border border-neutral-200 rounded-[4px] overflow-hidden flex items-center justify-center p-1">
          <svg
            viewBox="85 35 830 905"
            className="w-full h-[230px] sm:h-full max-h-[250px]"
            aria-label="India facility map with state outlines"
          >
            {/* All Indian States & UTs */}
            <g>
              {INDIA_STATES.map((st) => {
                const isSelectedState = st.id === fac.stateId;
                const isOperatingState = ACTIVE_STATE_IDS.has(st.id);
                return (
                  <path
                    key={st.id}
                    d={st.d}
                    fill={
                      isSelectedState
                        ? "#fed7aa"
                        : isOperatingState
                        ? "#f5ebe0"
                        : "#efefed"
                    }
                    stroke="#ffffff"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    className="transition-colors duration-200"
                  />
                );
              })}
            </g>

            {/* Outer subtle state edge definition */}
            <g pointerEvents="none">
              {INDIA_STATES.map((st) => (
                <path
                  key={`outline-${st.id}`}
                  d={st.d}
                  fill="none"
                  stroke="#d4d4d8"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              ))}
            </g>

            {/* Facility Callouts + Markers */}
            {INDIA_FACILITIES.map((f) => {
              const sel = f.id === selectedFacility;
              return (
                <g
                  key={f.id}
                  onClick={() => setSelectedFacility(f.id)}
                  className="cursor-pointer"
                >
                  {/* Callout line */}
                  <line
                    x1={f.cx}
                    y1={f.cy}
                    x2={f.lx}
                    y2={f.ly}
                    stroke={sel ? "#ff5e14" : "#525252"}
                    strokeWidth={sel ? "3.2" : "2"}
                  />

                  {/* Pulse ring for active facility */}
                  {sel && (
                    <circle
                      cx={f.cx}
                      cy={f.cy}
                      r="20"
                      fill="#ff5e14"
                      fillOpacity="0.2"
                    />
                  )}

                  {/* City pin */}
                  <circle
                    cx={f.cx}
                    cy={f.cy}
                    r={sel ? "10" : "7.5"}
                    fill={sel ? "#ff5e14" : "#262626"}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />

                  {/* City label pill */}
                  <text
                    x={f.anchor === "start" ? f.lx + 5 : f.lx - 5}
                    y={f.ly + 6}
                    textAnchor={f.anchor}
                    fontSize="24"
                    fontFamily="monospace"
                    fontWeight="bold"
                    fill={sel ? "#ea580c" : "#262626"}
                    stroke="#ffffff"
                    strokeWidth="6"
                    paintOrder="stroke"
                  >
                    {f.name.toUpperCase()}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Facility Details */}
        <div className="flex-1 flex flex-col justify-between gap-2.5">
          <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-[4px] flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-neutral-200/80">
                <MapPin className="w-3.5 h-3.5 text-[#ff5e14] shrink-0" />
                <span className="text-xs font-bold text-neutral-900">{fac.name}</span>
                <span className="text-[11px] text-neutral-700">{fac.state}</span>
                <span className="ml-auto text-[11px] font-mono font-bold text-neutral-900">
                  {fac.passRate}% pass
                </span>
              </div>

              <div className="space-y-2">
                {fac.branches.map((b) => (
                  <div
                    key={b.name}
                    className="flex items-center justify-between px-2.5 py-2 bg-white border border-neutral-200 rounded-[3px]"
                  >
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span className="text-xs font-semibold text-neutral-900 whitespace-nowrap">
                        {b.name} Branch
                      </span>
                    </div>
                    <div className="text-xs font-mono whitespace-nowrap">
                      <span className="font-bold text-neutral-950">{b.rate} u/h</span>
                      <span className="ml-2.5 text-neutral-700 font-medium">{b.passRate}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 pt-2 border-t border-neutral-200/70 flex items-center justify-between text-[11px] text-neutral-700 font-mono">
              <span>Plant Output: <strong className="text-neutral-950">{fac.activeRate} u/h</strong></span>
              <span>Delta: <strong className="text-emerald-700">+{fac.yieldDelta}%</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 3 Metrics */}
      <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-neutral-200 text-left">
        <div>
          <div className="text-base font-bold text-neutral-900 font-mono tabular-nums">
            {totalProduction} u/h
          </div>
          <div className="text-[10px] text-neutral-700 uppercase font-semibold">
            Active Production
          </div>
        </div>
        <div>
          <div className="text-base font-bold text-emerald-700 font-mono tabular-nums">
            +{avgYieldDelta}%
          </div>
          <div className="text-[10px] text-neutral-700 uppercase font-semibold">
            Yield Delta <span className="text-[9px] font-medium text-neutral-600 font-sans lowercase">(vs 98% base)</span>
          </div>
        </div>
        <div>
          <div className="text-base font-bold text-neutral-900 font-mono tabular-nums">
            {avgPassRate}%
          </div>
          <div className="text-[10px] text-neutral-700 uppercase font-semibold">
            Pass Rate
          </div>
        </div>
      </div>
    </div>
  );
}
