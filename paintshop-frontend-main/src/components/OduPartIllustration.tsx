"use client";

import React from "react";

interface OduPartIllustrationProps {
  partId: string;
  selected?: boolean;
  hasDefect?: boolean;
  className?: string;
}

/**
 * Clean engineering wireframe SVGs for the 6 AC ODU sheet-metal panels.
 * Isolated here so they can be easily adjusted or removed cleanly.
 */
export default function OduPartIllustration({
  partId,
  selected = false,
  hasDefect = false,
  className = "w-full h-full",
}: OduPartIllustrationProps) {
  const stroke = selected ? "#ea580c" : "#52525b";
  const muted = selected ? "#fdba74" : "#a1a1aa";
  const fill = selected ? "#fff7ed" : "#fafafa";
  const accentFill = selected ? "#ffedd5" : "#f4f4f5";

  return (
    <svg
      viewBox="0 0 120 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {partId === "top" && (
        <g>
          {/* Top Lid with folded perimeter hem & corner fastener dimples */}
          <rect x="14" y="12" width="92" height="48" rx="3" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <rect x="19" y="17" width="82" height="38" rx="1.5" fill="none" stroke={muted} strokeWidth="1" strokeDasharray="3 2" />
          <circle cx="22" cy="20" r="1.6" fill={stroke} />
          <circle cx="98" cy="20" r="1.6" fill={stroke} />
          <circle cx="22" cy="52" r="1.6" fill={stroke} />
          <circle cx="98" cy="52" r="1.6" fill={stroke} />
          {/* Subtle top stiffening bead */}
          <line x1="34" y1="36" x2="86" y2="36" stroke={muted} strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}

      {partId === "front" && (
        <g>
          {/* Front Panel with Circular Condenser Fan Grille */}
          <rect x="14" y="10" width="92" height="52" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
          {/* Fan grille circular aperture */}
          <circle cx="46" cy="36" r="19" fill={accentFill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="46" cy="36" r="13" fill="none" stroke={muted} strokeWidth="1" />
          <circle cx="46" cy="36" r="6" fill="none" stroke={stroke} strokeWidth="1.2" />
          {/* Radial grille ribs */}
          <line x1="27" y1="36" x2="65" y2="36" stroke={muted} strokeWidth="0.9" />
          <line x1="46" y1="17" x2="46" y2="55" stroke={muted} strokeWidth="0.9" />
          <line x1="33" y1="23" x2="59" y2="49" stroke={muted} strokeWidth="0.8" />
          <line x1="59" y1="23" x2="33" y2="49" stroke={muted} strokeWidth="0.8" />
          {/* Brand badge recess & vertical trim line */}
          <line x1="74" y1="14" x2="74" y2="58" stroke={muted} strokeWidth="0.9" strokeDasharray="2 2" />
          <rect x="81" y="24" width="16" height="6" rx="1" fill={accentFill} stroke={stroke} strokeWidth="1" />
          <line x1="81" y1="42" x2="97" y2="42" stroke={muted} strokeWidth="1.2" />
          <line x1="81" y1="46" x2="97" y2="46" stroke={muted} strokeWidth="1.2" />
        </g>
      )}

      {partId === "base" && (
        <g>
          {/* Base Pan Tray with raised sump rim */}
          <path
            d="M22 14 L98 14 L108 44 L12 44 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M27 19 L93 19 L100 39 L20 39 Z"
            fill={accentFill}
            stroke={muted}
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Compressor tripod mounting pads */}
          <circle cx="42" cy="28" r="2.8" fill="none" stroke={stroke} strokeWidth="1.2" />
          <circle cx="58" cy="33" r="2.8" fill="none" stroke={stroke} strokeWidth="1.2" />
          <circle cx="48" cy="35" r="2" fill="none" stroke={muted} strokeWidth="1" />
          {/* Condenser drain slots */}
          <rect x="74" y="25" width="14" height="2.8" rx="1" fill="none" stroke={stroke} strokeWidth="1" />
          <rect x="76" y="32" width="14" height="2.8" rx="1" fill="none" stroke={stroke} strokeWidth="1" />

          {/* 2 Vertical Base Stands supporting the base pan */}
          <rect x="26" y="44" width="10" height="20" rx="1" fill={accentFill} stroke={stroke} strokeWidth="1.5" />
          <line x1="23" y1="64" x2="39" y2="64" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="31" cy="54" r="1.3" fill={stroke} />

          <rect x="84" y="44" width="10" height="20" rx="1" fill={accentFill} stroke={stroke} strokeWidth="1.5" />
          <line x1="81" y1="64" x2="97" y2="64" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="89" cy="54" r="1.3" fill={stroke} />
        </g>
      )}

      {partId === "valve" && (
        <g>
          {/* Compact Valve Plate with 2 sharp angular extensions (non-round) */}
          <path
            d="M36 10 L76 10 L76 14 L86 19 L86 29 L76 33 L76 39 L86 44 L86 55 L76 60 L36 60 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Side mounting flange */}
          <line x1="42" y1="10" x2="42" y2="60" stroke={muted} strokeWidth="1" strokeDasharray="2 2" />
          {/* Top and bottom service valve cutouts */}
          <circle cx="59" cy="24" r="6" fill={accentFill} stroke={stroke} strokeWidth="1.3" />
          <circle cx="59" cy="24" r="2.2" fill={stroke} />
          <circle cx="59" cy="46" r="7" fill={accentFill} stroke={stroke} strokeWidth="1.3" />
          <circle cx="59" cy="46" r="2.8" fill={stroke} />
          {/* Fastener tab holes */}
          <circle cx="39" cy="17" r="1.3" fill={stroke} />
          <circle cx="39" cy="53" r="1.3" fill={stroke} />
        </g>
      )}

      {partId === "sideR" && (
        <g>
          {/* Right Side Louvered Panel + Terminal Box Cutout */}
          <rect x="26" y="8" width="68" height="56" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          {/* Louvered ventilation slots */}
          {[16, 21, 26, 31, 36].map((y) => (
            <line key={y} x1="35" y1={y} x2="72" y2={y} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          ))}
          {/* Lower valve/wiring pocket */}
          <rect x="64" y="43" width="22" height="14" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth="1.1" />
          <line x1="33" y1="8" x2="33" y2="64" stroke={muted} strokeWidth="0.9" strokeDasharray="2 2" />
        </g>
      )}

      {partId === "sideL" && (
        <g>
          {/* Left Side Panel — noticeably smaller in width than Side R */}
          <rect x="39" y="8" width="42" height="56" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          {/* Handle pocket recess */}
          <rect x="50" y="15" width="20" height="7" rx="2.5" fill={accentFill} stroke={stroke} strokeWidth="1.2" />
          {/* Horizontal stamped reinforcement ribs */}
          <line x1="46" y1="32" x2="74" y2="32" stroke={muted} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="46" y1="40" x2="74" y2="40" stroke={muted} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="46" y1="48" x2="74" y2="48" stroke={muted} strokeWidth="1.6" strokeLinecap="round" />
          {/* Edge flange */}
          <line x1="76" y1="8" x2="76" y2="64" stroke={muted} strokeWidth="0.9" strokeDasharray="2 2" />
        </g>
      )}

      {/* Subtle defect highlight dot if part currently has flagged defects */}
      {hasDefect && (
        <circle cx="96" cy="16" r="4" fill="#e11d48" stroke="#ffffff" strokeWidth="1.2" />
      )}
    </svg>
  );
}
