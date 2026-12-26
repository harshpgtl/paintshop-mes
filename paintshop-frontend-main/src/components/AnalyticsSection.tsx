"use client";

import React, { useMemo, useState } from "react";
import StatCards from "@/components/StatCards";
import OduPanelDefectMap from "@/components/OduPanelDefectMap";
import { DefectEvent, TelemetryData } from "@/types";
import {
  ALL_PART_CLASSES,
  PART_CLASSES_18,
  PART_CLASSES_20,
  PART_CLASSES_WINDOW,
} from "@/data/mockData";
import { Cpu } from "lucide-react";

interface AnalyticsSectionProps {
  telemetry: TelemetryData;
  logs?: DefectEvent[];
  totalInspected?: number;
  revisedCount?: number;
  cumulativeClassCounts?: Record<string, number>;
  cumulativeDefectCounts?: {
    scratch: number;
    dent: number;
    runSag: number;
    orangePeel: number;
  };
}

type LineFilter = "ALL" | "20" | "18" | "WINDOW";

export default function AnalyticsSection({
  telemetry,
  logs = [],
  totalInspected,
  revisedCount = 0,
  cumulativeClassCounts,
  cumulativeDefectCounts,
}: AnalyticsSectionProps) {
  const [lineFilter, setLineFilter] = useState<LineFilter>("ALL");

  // Pending quality review count directly from live defect logs
  const pendingReviewCount = useMemo(
    () =>
      logs.filter((l) => l.status === "Pending" || l.status === "Flagged").length,
    [logs]
  );

  // Merge cumulative counts (unbounded by log list slice) or compute directly from logs
  const resolvedCounts = useMemo(() => {
    if (cumulativeClassCounts) return cumulativeClassCounts;
    const counts: Record<string, number> = Object.fromEntries(
      ALL_PART_CLASSES.map((c) => [c, 0])
    );
    logs.forEach((item) => {
      const p = (item.partName || "").toLowerCase().trim();
      const match =
        ALL_PART_CLASSES.find((c) => c === p) ||
        ALL_PART_CLASSES.find((c) => p.includes(c) || c.includes(p)) ||
        ALL_PART_CLASSES.find((c) => p.startsWith(c.split("_")[0]));
      if (match) counts[match] = (counts[match] || 0) + 1;
      else counts["cabinet"] = (counts["cabinet"] || 0) + 1;
    });
    return counts;
  }, [cumulativeClassCounts, logs]);

  const active20Count = useMemo(
    () => PART_CLASSES_20.reduce((sum, cls) => sum + (resolvedCounts[cls] || 0), 0),
    [resolvedCounts]
  );

  const completed18Count = useMemo(
    () => PART_CLASSES_18.reduce((sum, cls) => sum + (resolvedCounts[cls] || 0), 0),
    [resolvedCounts]
  );

  const windowCount = useMemo(
    () =>
      PART_CLASSES_WINDOW.reduce((sum, cls) => sum + (resolvedCounts[cls] || 0), 0),
    [resolvedCounts]
  );

  const computedTotalInspected =
    totalInspected !== undefined
      ? totalInspected
      : Object.values(resolvedCounts).reduce((a, b) => a + b, 0);

  // Visible classes based on line filter
  const classDistribution = useMemo(() => {
    const targetList =
      lineFilter === "20"
        ? PART_CLASSES_20
        : lineFilter === "18"
        ? PART_CLASSES_18
        : lineFilter === "WINDOW"
        ? PART_CLASSES_WINDOW
        : ALL_PART_CLASSES;

    const groupTotal = targetList.reduce(
      (sum, cls) => sum + (resolvedCounts[cls] || 0),
      0
    );

    return targetList
      .map((cls) => {
        const count = resolvedCounts[cls] || 0;
        const is18 = (PART_CLASSES_18 as readonly string[]).includes(cls);
        const isWindow = (PART_CLASSES_WINDOW as readonly string[]).includes(cls);
        return {
          className: cls,
          count,
          percent: groupTotal > 0 ? Math.round((count / groupTotal) * 100) : 0,
          lineTag: is18 ? '18" done' : isWindow ? "win" : '20" live',
          isDone: is18,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [lineFilter, resolvedCounts]);

  // Defect pareto — 4 canonical failure modes, live reactive
  const { paretoItems, totalDefectCount } = useMemo(() => {
    let scratch = 0,
      dent = 0,
      runSag = 0,
      orangePeel = 0;

    if (cumulativeDefectCounts) {
      scratch = cumulativeDefectCounts.scratch;
      dent = cumulativeDefectCounts.dent;
      runSag = cumulativeDefectCounts.runSag;
      orangePeel = cumulativeDefectCounts.orangePeel;
    } else {
      logs.forEach((item) => {
        const d = (item.defectType || "").toUpperCase();
        if (d.includes("SCRATCH")) scratch++;
        else if (d.includes("DENT")) dent++;
        else if (d.includes("RUN") || d.includes("SAG")) runSag++;
        else if (d.includes("ORANGE") || d.includes("PEEL")) orangePeel++;
      });
    }

    const total = scratch + dent + runSag + orangePeel;
    const safeTotal = total > 0 ? total : 1;

    return {
      totalDefectCount: total,
      paretoItems: [
        {
          label: "Scratch",
          count: scratch,
          percent: total > 0 ? Math.round((scratch / safeTotal) * 100) : 0,
          color: "bg-red-500",
        },
        {
          label: "Dent",
          count: dent,
          percent: total > 0 ? Math.round((dent / safeTotal) * 100) : 0,
          color: "bg-blue-600",
        },
        {
          label: "Paint Run / Sag",
          count: runSag,
          percent: total > 0 ? Math.round((runSag / safeTotal) * 100) : 0,
          color: "bg-[#ff5e14]",
        },
        {
          label: "Orange Peel",
          count: orangePeel,
          percent: total > 0 ? Math.round((orangePeel / safeTotal) * 100) : 0,
          color: "bg-amber-500",
        },
      ],
    };
  }, [cumulativeDefectCounts, logs]);

  return (
    <div className="space-y-5">
      {/* Row 1: Dynamic KPI Stat Cards */}
      <StatCards
        inspectedCount={computedTotalInspected}
        pendingReviewCount={pendingReviewCount}
        active20Count={active20Count}
        completed18Count={completed18Count}
        windowCount={windowCount}
      />

      {/* Row 2: Part Classes Distribution (Live Counts Only) */}
      <div>
        <div>
          <div className="bg-white border border-neutral-200/90 p-5 shadow-xs rounded-[6px] h-full flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-orange-50 border border-orange-200 flex items-center justify-center text-[#ff5e14] rounded-[4px]">
                  <Cpu className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-tight">
                    Part Classes Distribution
                  </h3>
                  <p className="text-[11px] text-neutral-700 font-medium">
                    20&quot; active ({active20Count}) · 18&quot; done ({completed18Count}) · Window ({windowCount}) · System Revisions ({revisedCount})
                  </p>
                </div>
              </div>

              {/* Compact Model Line Filter */}
              <div className="flex gap-0.5 bg-neutral-100 p-0.5 border border-neutral-200 rounded-[4px]">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "20", label: '20" Run' },
                    { key: "18", label: '18" Done' },
                    { key: "WINDOW", label: "Win" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setLineFilter(tab.key)}
                    className={`px-1.5 py-0.5 text-[10px] font-semibold transition-all rounded-[3px] flex items-center gap-1 cursor-pointer ${
                      lineFilter === tab.key
                        ? "bg-white text-neutral-950 shadow-xs border border-neutral-200/80"
                        : "text-neutral-700 hover:text-neutral-950"
                    }`}
                  >
                    {tab.key === "20" && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#ff5e14] inline-block" />
                    )}
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 flex-1 content-start max-h-[225px] overflow-y-auto pr-0.5">
              {classDistribution.map((item) => (
                <div key={item.className}>
                  <div className="flex items-center justify-between text-[11px] font-mono mb-0.5">
                    <span
                      className={`truncate ${
                        item.isDone ? "text-neutral-700 font-medium" : "text-neutral-950 font-semibold"
                      }`}
                      title={item.className}
                    >
                      {item.className}
                    </span>
                    <span className="text-neutral-800 font-semibold ml-1 shrink-0 tabular-nums">
                      {item.count}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        style={{
                          width: `${item.count > 0 ? Math.max(item.percent, 4) : 0}%`,
                        }}
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.isDone ? "bg-neutral-500" : "bg-[#ff5e14]"
                        }`}
                      />
                    </div>
                    <span className="text-[9px] font-mono text-neutral-700 font-medium shrink-0 tabular-nums w-7 text-right">
                      {item.percent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: AC ODU Panel Defect Map + Defect Category Pareto */}
      <div>
        <OduPanelDefectMap logs={logs} classCounts={resolvedCounts} />
      </div>
    </div>
  );
}
