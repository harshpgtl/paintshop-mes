"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, Layers } from "lucide-react";
import { DefectEvent } from "@/types";
import OduPartIllustration from "@/components/OduPartIllustration";

// Toggle to easily show/hide part CAD illustrations if needed
const SHOW_PART_DRAWINGS = true;

interface OduPanelMeta {
  id: string;
  name: string;
  keyName: string;
  sapCode: string;
  prefixes: string[];
}

const ODU_PANEL_DEFS: OduPanelMeta[] = [
  { id: "top",   name: "Top Panel",   keyName: "top_20 / top_18 / polar",    sapCode: "SAP-41008101", prefixes: ["top_"] },
  { id: "front", name: "Front Panel", keyName: "front_20 / front_18",        sapCode: "SAP-41008292", prefixes: ["front_"] },
  { id: "base",  name: "Base Pan",    keyName: "base_20 / base_18 / base_w", sapCode: "SAP-41008450", prefixes: ["base_"] },
  { id: "valve", name: "Valve Plate", keyName: "valve_20 / valve_18",        sapCode: "SAP-41008510", prefixes: ["valve_"] },
  { id: "sideR", name: "Side R",      keyName: "sider_20 / sider_18",        sapCode: "SAP-41008312", prefixes: ["sider_"] },
  { id: "sideL", name: "Side L",      keyName: "sidel_20 / sidel_18",        sapCode: "SAP-41008322", prefixes: ["sidel_"] },
];

interface OduPanelDefectMapProps {
  logs?: DefectEvent[];
  classCounts?: Record<string, number>;
}

export default function OduPanelDefectMap({
  logs = [],
  classCounts,
}: OduPanelDefectMapProps) {
  const [selectedOduPart, setSelectedOduPart] = useState<string>("front");

  const panels = useMemo(() => {
    return ODU_PANEL_DEFS.map((def) => {
      const matchingLogs = logs.filter((l) => {
        const p = (l.partName || "").toLowerCase();
        return def.prefixes.some((pre) => p.startsWith(pre));
      });
      const defects = matchingLogs.filter(
        (l) => l.severity === "CRITICAL" || l.severity === "WARNING"
      );

      let total = matchingLogs.length;
      if (classCounts) {
        const summed = Object.entries(classCounts)
          .filter(([cls]) => def.prefixes.some((pre) => cls.startsWith(pre)))
          .reduce((acc, [, count]) => acc + count, 0);
        if (summed > 0) total = summed;
      }

      const passRate =
        total > 0
          ? +(((total - defects.length) / total) * 100).toFixed(1)
          : 100;

      const latestDefect = defects[0];
      const status: "OPTIMAL" | "DEFECT_FLAGGED" | "WARNING" =
        defects.some((d) => d.severity === "CRITICAL")
          ? "DEFECT_FLAGGED"
          : defects.length > 0
          ? "WARNING"
          : "OPTIMAL";

      return {
        ...def,
        total,
        defectCount: defects.length,
        defectLabel: latestDefect
          ? `${defects.length} ${latestDefect.defectType} (${latestDefect.id})`
          : null,
        passRate,
        status,
      };
    });
  }, [logs, classCounts]);

  const part = panels.find((p) => p.id === selectedOduPart) || panels[1];

  const statusDot = (s: "OPTIMAL" | "DEFECT_FLAGGED" | "WARNING") =>
    s === "DEFECT_FLAGGED"
      ? "bg-rose-500"
      : s === "WARNING"
      ? "bg-amber-400"
      : "bg-emerald-500";

  return (
    <div className="bg-white border border-neutral-200/90 p-5 shadow-xs flex flex-col justify-between rounded-[6px] h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-orange-50 border border-orange-200 flex items-center justify-center text-[#ff5e14] rounded-[4px]">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-tight">
              AC ODU Panel Defect Map
            </h3>
            <p className="text-[11px] text-neutral-700">6 Structural Enclosure Panels</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 flex-1">
        {/* 6 Panels Grid */}
        <div className="w-full sm:w-1/2 grid grid-cols-3 sm:grid-cols-2 gap-1.5">
          {panels.map((p) => {
            const sel = p.id === selectedOduPart;
            return (
              <button
                key={p.id}
                onClick={() => setSelectedOduPart(p.id)}
                className={`p-2 text-left border rounded-[3px] transition-all flex flex-col justify-between cursor-pointer ${
                  sel
                    ? "border-[#ff5e14] bg-orange-50/40 ring-1 ring-[#ff5e14]/40"
                    : "border-neutral-200 bg-white hover:border-neutral-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-neutral-900 uppercase leading-tight">
                    {p.name}
                  </span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot(p.status)}`} />
                </div>

                {SHOW_PART_DRAWINGS ? (
                  <div className="my-1 h-9 flex items-center justify-center">
                    <OduPartIllustration
                      partId={p.id}
                      selected={sel}
                      hasDefect={p.defectCount > 0}
                    />
                  </div>
                ) : null}

                <span className="text-[9px] font-mono text-neutral-700 font-medium block">
                  {p.passRate}% FPY ({p.total})
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Panel Detail */}
        <div className="w-full sm:w-1/2 p-3 bg-neutral-50 border border-neutral-200 rounded-[4px] flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between mb-2">
              <div>
                <h4 className="text-xs font-bold text-neutral-950">{part.name}</h4>
                <p className="text-[10px] text-neutral-700 font-mono">{part.keyName}</p>
              </div>
              <span
                className={`text-[9px] font-bold uppercase px-1.5 py-0.5 border rounded-[3px] shrink-0 ${
                  part.status === "DEFECT_FLAGGED"
                    ? "text-rose-700 bg-rose-50 border-rose-200"
                    : part.status === "WARNING"
                    ? "text-amber-700 bg-amber-50 border-amber-200"
                    : "text-neutral-800 bg-neutral-100 border-neutral-300"
                }`}
              >
                {part.status === "DEFECT_FLAGGED"
                  ? "Defect"
                  : part.status === "WARNING"
                  ? "Warning"
                  : "OK"}
              </span>
            </div>

            {SHOW_PART_DRAWINGS ? (
              <div className="my-2 p-2 bg-white border border-neutral-200/80 rounded-[3px] h-20 flex items-center justify-center">
                <OduPartIllustration
                  partId={part.id}
                  selected={true}
                  hasDefect={part.defectCount > 0}
                />
              </div>
            ) : null}

            <div className="space-y-1.5 text-[11px] mt-2">
              <div className="flex justify-between py-1 border-b border-neutral-200">
                <span className="text-neutral-700 font-medium">SAP Code</span>
                <span className="font-mono font-bold text-neutral-950">{part.sapCode}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200">
                <span className="text-neutral-700 font-medium">Surface Defect</span>
                <span className="font-mono font-bold">
                  {part.defectLabel ? (
                    <span className="text-rose-700 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {part.defectLabel}
                    </span>
                  ) : (
                    <span className="text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Clear
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-neutral-700 font-medium">First-Pass Yield</span>
                <span className="font-mono font-bold text-neutral-950">{part.passRate}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
