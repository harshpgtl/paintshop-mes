"use client";

import React from "react";
import { ArrowUpRight, PackageCheck, Flag } from "lucide-react";
import { motion } from "framer-motion";

interface DottedBarProps {
  color: string;
  heights: number[];
  maxDots?: number;
}

function DottedSparkline({ color, heights, maxDots = 7 }: DottedBarProps) {
  return (
    <div className="flex items-end gap-[3px] h-10 shrink-0">
      {heights.map((count, colIdx) => (
        <div key={colIdx} className="flex flex-col-reverse gap-[3px] justify-start">
          {Array.from({ length: maxDots }).map((_, dotIdx) => {
            const isFilled = dotIdx < count;
            return (
              <span
                key={dotIdx}
                className={`w-[3px] h-[3px] transition-opacity ${
                  isFilled ? color : "bg-neutral-200 opacity-60"
                }`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

interface StatCardsProps {
  inspectedCount: number;
  pendingReviewCount: number;
  active20Count: number;
  completed18Count: number;
  windowCount: number;
}

export default function StatCards({
  inspectedCount,
  pendingReviewCount,
  active20Count,
  completed18Count,
  windowCount,
}: StatCardsProps) {
  const stepHeights = Array.from({ length: 14 }, (_, i) =>
    Math.min(7, Math.max(1, Math.round(2 + (i / 13) * 4 + ((inspectedCount + i) % 2))))
  );

  const reviewHeights = Array.from({ length: 14 }, (_, i) =>
    Math.min(
      7,
      Math.max(1, Math.round(1 + ((pendingReviewCount + i * 3) % 5)))
    )
  );

  const cards = [
    {
      id: "inspected",
      title: "Items Counted",
      icon: PackageCheck,
      iconBg: "bg-neutral-100 text-neutral-800 border border-neutral-200",
      rawValue: inspectedCount,
      value: inspectedCount.toLocaleString(),
      subMetric: `${active20Count} live (20") · ${completed18Count} done (18") · ${windowCount} win`,
      dotColor: "bg-neutral-900",
      dotHeights: stepHeights,
    },
    {
      id: "pending",
      title: "Flagged Items",
      icon: Flag,
      iconBg: "bg-orange-50 text-[#ff5e14] border border-orange-200",
      rawValue: pendingReviewCount,
      value: pendingReviewCount.toLocaleString(),
      subMetric:
        pendingReviewCount === 0
          ? "No flagged issues"
          : `${pendingReviewCount} flagged for review`,
      dotColor: "bg-[#ff5e14]",
      dotHeights: reviewHeights,
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
      {cards.map((card, idx) => {
        const IconComponent = card.icon;
        return (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.05 }}
            className="group relative bg-white p-4 border border-neutral-200/90 shadow-xs flex flex-col justify-between rounded-[6px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 flex items-center justify-center ${card.iconBg} rounded-[4px]`}>
                  <IconComponent className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-semibold text-neutral-800 uppercase tracking-tight">
                  {card.title}
                </span>
              </div>
              <span className="h-6 w-6 flex items-center justify-center text-neutral-600">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>

            {/* Value & Sparkline */}
            <div className="flex items-end justify-between mt-2">
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-neutral-950 tracking-tight font-mono tabular-nums">
                  {card.value}
                </div>
                <div className="mt-1 text-[11px] text-neutral-700 font-medium font-mono">
                  {card.subMetric}
                </div>
              </div>

              {card.rawValue > 0 ? (
                <DottedSparkline
                  color={card.dotColor}
                  heights={card.dotHeights}
                />
              ) : null}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
