"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Copy,
  Play,
  Aperture,
  Scan,
  Search,
  Filter,
  Download,
  Plus,
  Video,
  BarChart3,
  AlertOctagon,
  Bell,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  CameraOff,
  Activity,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Check,
  Thermometer,
  Droplets,
  TrendingUp,
  ShoppingBag,
  Hourglass,
  ArrowUpRight,
  Cpu,
  Layers,
  MapPin,
  Building2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import OduPartIllustration from "@/components/OduPartIllustration";

const NAV_GROUPS = [
  {
    group: "Overview",
    items: [
      { id: "start", label: "Start" },
      { id: "principles", label: "Principles" },
    ],
  },
  {
    group: "Foundations",
    items: [
      { id: "colour", label: "Colour" },
      { id: "type", label: "Typography" },
      { id: "space", label: "Space & shape" },
      { id: "icons", label: "Icons" },
      { id: "motion", label: "Motion" },
    ],
  },
  {
    group: "Components",
    items: [
      { id: "badges", label: "Badges & status" },
      { id: "actions", label: "Buttons & actions" },
      { id: "charts", label: "Dot matrix & graphs" },
      { id: "cards", label: "Cards & lists" },
      { id: "controls", label: "Controls & inputs" },
      { id: "telemetry", label: "CAD & telemetry" },
      { id: "feedback", label: "Empty states" },
    ],
  },
  {
    group: "Reference",
    items: [
      { id: "screens", label: "Screen anatomy" },
      { id: "rules", label: "Do and do not" },
      { id: "handoff", label: "Code handoff" },
    ],
  },
] as const;

const BRAND_SWATCHES = [
  { name: "Signal Orange", hex: "#ff5e14", role: "Primary CTA & active tab", darkText: false },
  { name: "Orange Hover", hex: "#e84e05", role: "Hover state", darkText: false },
  { name: "Orange Soft", hex: "#fff3ec", role: "Active row & focus tint", darkText: true },
  { name: "App Canvas", hex: "#fcfcfd", role: "Viewport background", darkText: true },
  { name: "Card Surface", hex: "#ffffff", role: "Panel background", darkText: true },
  { name: "Subtle Well", hex: "#fafafa", role: "Metadata well (neutral-50)", darkText: true },
  { name: "Border Line", hex: "#e5e5e5", role: "1px card hairline", darkText: true },
  { name: "Primary Ink", hex: "#0a0a0a", role: "Headings & KPI values", darkText: false },
];

const SEMANTIC_SWATCHES = [
  { name: "Critical Red", hex: "#dc2626", role: "Critical defects & rework", darkText: false },
  { name: "Warning Amber", hex: "#d97706", role: "Warnings & drift alerts", darkText: false },
  { name: "Verified Emerald", hex: "#059669", role: "Optimal status & yield delta", darkText: false },
  { name: "Telemetry Blue", hex: "#2563eb", role: "Humidity & dent series", darkText: false },
];

const ICON_SET = [
  { name: "Aperture", Icon: Aperture },
  { name: "Scan", Icon: Scan },
  { name: "Video", Icon: Video },
  { name: "CameraOff", Icon: CameraOff },
  { name: "Play", Icon: Play },
  { name: "Activity", Icon: Activity },
  { name: "BarChart3", Icon: BarChart3 },
  { name: "TrendingUp", Icon: TrendingUp },
  { name: "Cpu", Icon: Cpu },
  { name: "Layers", Icon: Layers },
  { name: "Database", Icon: Database },
  { name: "AlertOctagon", Icon: AlertOctagon },
  { name: "Bell", Icon: Bell },
  { name: "ShieldAlert", Icon: ShieldAlert },
  { name: "AlertTriangle", Icon: AlertTriangle },
  { name: "CheckCircle2", Icon: CheckCircle2 },
  { name: "Thermometer", Icon: Thermometer },
  { name: "Droplets", Icon: Droplets },
  { name: "ShoppingBag", Icon: ShoppingBag },
  { name: "Hourglass", Icon: Hourglass },
  { name: "MapPin", Icon: MapPin },
  { name: "Building2", Icon: Building2 },
  { name: "Search", Icon: Search },
  { name: "Filter", Icon: Filter },
  { name: "Download", Icon: Download },
  { name: "Plus", Icon: Plus },
  { name: "Copy", Icon: Copy },
  { name: "Check", Icon: Check },
  { name: "ArrowUpRight", Icon: ArrowUpRight },
  { name: "PanelLeftClose", Icon: PanelLeftClose },
  { name: "PanelLeftOpen", Icon: PanelLeftOpen },
];

const SPACING_STEPS = [
  { token: "--s-1", px: 4, label: "4px · micro gap" },
  { token: "--s-2", px: 8, label: "8px · stack gap" },
  { token: "--s-3", px: 12, label: "12px · compact pad" },
  { token: "--s-4", px: 16, label: "16px · KPI pad" },
  { token: "--s-5", px: 20, label: "20px · analytics grid" },
  { token: "--s-6", px: 24, label: "24px · page gutter" },
];

const RADII_SPECIMENS = [
  { label: "2px", token: "rounded-[2px]", use: "BBox & LATEST tag" },
  { label: "3px", token: "rounded-[3px]", use: "Badges & pills" },
  { label: "4px", token: "rounded-[4px]", use: "Buttons, inputs, wells" },
  { label: "6px", token: "rounded-[6px]", use: "Outer cards" },
  { label: "full", token: "rounded-full", use: "Dots & bars" },
];

const ODU_PARTS = [
  { id: "top", label: "Top Panel" },
  { id: "front", label: "Front Panel" },
  { id: "base", label: "Base Pan" },
  { id: "valve", label: "Valve Plate" },
  { id: "sideR", label: "Side R" },
  { id: "sideL", label: "Side L" },
] as const;

export default function DesignSystemPage() {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState<string>("start");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Interactive motion & control states
  const [demoStack, setDemoStack] = useState([
    { id: "#FL-00102", part: "front_20", cam: "FRONT", conf: "98.4%" },
    { id: "#FL-00101", part: "valve_20", cam: "FRONT", conf: "94.1%" },
    { id: "#FL-00100", part: "base_20", cam: "BACK", conf: "96.8%" },
  ]);
  const stackCounterRef = useRef(103);
  const [mountReplayKey, setMountReplayKey] = useState(0);
  const [demoDetecting, setDemoDetecting] = useState(true);
  const [demoUndistort, setDemoUndistort] = useState(true);
  const [demoRoi, setDemoRoi] = useState(false);
  const [demoSeverity, setDemoSeverity] = useState("ALL");
  const [selectedOdu, setSelectedOdu] = useState<string>("valve");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2200);
  };

  const copyToken = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    showToast(`Copied ${text}`);
  };

  const handleSimulateStack = () => {
    const parts = [
      { part: "front_20", cam: "FRONT", conf: "99.1%" },
      { part: "base_20", cam: "BACK", conf: "95.4%" },
      { part: "valve_20", cam: "FRONT", conf: "93.8%" },
      { part: "top_20_polar", cam: "FRONT", conf: "97.6%" },
    ];
    const sample = parts[stackCounterRef.current % parts.length];
    const id = `#FL-${String(stackCounterRef.current++).padStart(5, "0")}`;
    setDemoStack((prev) => [{ id, ...sample }, ...prev].slice(0, 4));
  };

  const scrollAnimRef = useRef<number | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const targetScrollRef = useRef<number>(0);

  const cancelScrollAnimations = () => {
    if (scrollAnimRef.current !== null) {
      cancelAnimationFrame(scrollAnimRef.current);
      scrollAnimRef.current = null;
    }
    if (wheelRafRef.current !== null) {
      cancelAnimationFrame(wheelRafRef.current);
      wheelRafRef.current = null;
    }
  };

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const root = scrollContainerRef.current;
    const el = document.getElementById(id);
    if (!root || !el) return;

    cancelScrollAnimations();

    const startTop = root.scrollTop;
    const rootRect = root.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop = Math.max(
      0,
      Math.min(
        root.scrollHeight - root.clientHeight,
        startTop + (elRect.top - rootRect.top) - 24
      )
    );
    const delta = targetTop - startTop;
    if (Math.abs(delta) < 1) return;

    // Calm editorial glide duration (640ms–960ms scaled by distance)
    const duration = Math.min(960, Math.max(640, 520 + Math.abs(delta) * 0.2));
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth cubic-out deceleration — responsive start, unhurried landing
      const eased = 1 - Math.pow(1 - t, 3);
      const nextTop = startTop + delta * eased;
      root.scrollTop = nextTop;
      targetScrollRef.current = nextTop;

      if (t < 1) {
        scrollAnimRef.current = requestAnimationFrame(step);
      } else {
        scrollAnimRef.current = null;
      }
    };

    scrollAnimRef.current = requestAnimationFrame(step);
  };

  // Gentle damped wheel glide (reduces harsh scroll jumps into a calm, balanced glide)
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;
    targetScrollRef.current = root.scrollTop;

    let lastTime = performance.now();

    const animateWheel = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const diff = targetScrollRef.current - root.scrollTop;
      if (Math.abs(diff) < 0.5) {
        root.scrollTop = targetScrollRef.current;
        wheelRafRef.current = null;
        return;
      }

      // Frame-rate independent exponential smoothing (calm, unhurried glide)
      const factor = 1 - Math.exp(-5.4 * dt);
      root.scrollTop += diff * factor;
      wheelRafRef.current = requestAnimationFrame(animateWheel);
    };

    const handleWheel = (e: WheelEvent) => {
      // Allow browser zoom (Ctrl+wheel) and horizontal overflow tables natively
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest(".overflow-y-auto") && target.closest(".overflow-y-auto") !== root) {
        return;
      }

      e.preventDefault();
      if (scrollAnimRef.current !== null) {
        cancelAnimationFrame(scrollAnimRef.current);
        scrollAnimRef.current = null;
        targetScrollRef.current = root.scrollTop;
      }

      // Normalize deltaMode, cap single-tick spike at 72px, and apply calm 0.46 scaling
      const rawDelta =
        e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * root.clientHeight : e.deltaY;
      const clampedDelta = Math.sign(rawDelta) * Math.min(72, Math.abs(rawDelta));
      const maxScroll = root.scrollHeight - root.clientHeight;
      targetScrollRef.current = Math.max(
        0,
        Math.min(maxScroll, targetScrollRef.current + clampedDelta * 0.46)
      );

      if (wheelRafRef.current === null) {
        lastTime = performance.now();
        wheelRafRef.current = requestAnimationFrame(animateWheel);
      }
    };

    root.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      root.removeEventListener("wheel", handleWheel);
      cancelScrollAnimations();
    };
  }, []);

  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;
    const allIds = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));

    const handleScroll = () => {
      if (wheelRafRef.current === null && scrollAnimRef.current === null) {
        targetScrollRef.current = root.scrollTop;
      }
      const topOffset = root.getBoundingClientRect().top + 120;
      let current = allIds[0];
      for (const id of allIds) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= topOffset) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    root.addEventListener("scroll", handleScroll, { passive: true });
    return () => root.removeEventListener("scroll", handleScroll);
  }, []);

  // SVG forecast curve points
  const chartActual = [
    { x: 32, y: 66 },
    { x: 80, y: 58 },
    { x: 128, y: 50 },
    { x: 176, y: 44 },
    { x: 224, y: 36 },
    { x: 272, y: 30 },
  ];
  const chartForecast = [
    { x: 272, y: 30 },
    { x: 320, y: 24 },
    { x: 368, y: 18 },
    { x: 416, y: 13 },
  ];

  return (
    <div
      ref={scrollContainerRef}
      className="h-screen w-screen overflow-y-auto bg-[#fcfcfd] text-neutral-900 select-text"
    >
      {/* Floating Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-5 right-5 z-50 px-3.5 py-2 bg-neutral-950 text-white text-xs font-mono rounded-[4px] shadow-lg border border-neutral-800 flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-[#ff5e14]" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] gap-8 lg:gap-10">
        {/* Sticky Left Index */}
        <aside className="hidden lg:flex flex-col sticky top-0 h-screen overflow-y-auto py-8 border-r border-neutral-200 pr-5 [scrollbar-width:none]">
          <div className="flex items-center gap-2 pb-4 border-b border-neutral-200 mb-4">
            <img src="/logo.png" alt="PG Logo" className="h-5 w-auto object-contain shrink-0" />
            <span className="font-semibold text-[14px] tracking-tight text-neutral-950 uppercase">
              PaintShop<span className="font-black text-[#ff5e14]">MES</span>
            </span>
          </div>

          <Link
            href="/"
            className="mb-5 px-2.5 py-1.5 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-[4px] text-[11px] font-mono font-semibold text-neutral-800 flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3 h-3 text-[#ff5e14]" />
            <span>Back to Live MES</span>
          </Link>

          <nav className="space-y-4">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 px-2 mb-1">
                  {grp.group}
                </div>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => scrollToSection(item.id)}
                        className={`w-full text-left px-2.5 py-1.5 text-xs rounded-[4px] transition-colors cursor-pointer ${
                          active
                            ? "bg-[#ff5e14] text-white font-semibold"
                            : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 font-medium"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        {/* Mobile Top Bar */}
        <div className="lg:hidden pt-5 pb-3 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="PG Logo" className="h-5 w-auto object-contain" />
            <span className="font-semibold text-sm text-neutral-950 uppercase">
              PaintShop<span className="font-black text-[#ff5e14]">MES</span>
            </span>
          </div>
          <Link
            href="/"
            className="px-2.5 py-1 bg-white border border-neutral-200 rounded-[4px] text-[11px] font-mono font-semibold text-neutral-800 flex items-center gap-1"
          >
            <ArrowLeft className="w-3 h-3 text-[#ff5e14]" />
            <span>MES</span>
          </Link>
        </div>

        {/* Main Content */}
        <main className="py-8 lg:py-10 space-y-12 pb-24">
          {/* 1. START */}
          <section id="start" className="scroll-mt-8">
            <div className="bg-white border border-neutral-200 border-t-2 border-t-[#ff5e14] rounded-[6px] p-6 sm:p-7 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img src="/logo.png" alt="PG Logo" className="h-6 w-auto object-contain" />
                  <span className="text-sm font-bold text-neutral-950 uppercase tracking-tight">
                    PaintShop<span className="font-black text-[#ff5e14]">MES</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-700">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ff5e14]" />
                    v1.0
                  </span>
                  <span className="text-neutral-300">/</span>
                  <span>Geist + Geist Mono</span>
                  <span className="text-neutral-300">/</span>
                  <span>Tailwind v4</span>
                </div>
              </div>

              <div>
                <h1 className="text-3xl font-bold tracking-tight text-neutral-950">
                  PaintShopMES Design System
                </h1>
                <p className="text-sm sm:text-[15px] text-neutral-700 mt-2 max-w-2xl leading-relaxed">
                  A high-contrast design system built around visual hierarchy and shared tokens. Crafted for paintshop monitoring, part types, metrology and defects.
                </p>
              </div>

              <div className="pt-3.5 border-t border-neutral-200 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[11px] font-mono text-neutral-700">
                <span>
                  Canvas <strong className="text-neutral-950">#fcfcfd</strong>
                </span>
                <span>
                  Signal <strong className="text-[#ff5e14]">#ff5e14</strong>
                </span>
                <span>
                  Type <strong className="text-neutral-950">Geist + Mono</strong>
                </span>
                <span>
                  Radius <strong className="text-neutral-950">4px / 6px</strong>
                </span>
              </div>
            </div>
          </section>

          {/* 2. PRINCIPLES */}
          <section id="principles" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Core principles
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  n: "01",
                  title: "Prioritizes light readability",
                  desc: "Pairs #fcfcfd canvas with #ffffff cards and 1px borders to cut screen glare under shop lights and projectors.",
                },
                {
                  n: "02",
                  title: "Isolates one signal accent",
                  desc: "Reserves #ff5e14 strictly for primary actions, active routes, and live arrivals so operators spot state at a glance.",
                },
                {
                  n: "03",
                  title: "Locks numeric alignment",
                  desc: "Uses Geist Mono tabular-nums so live FPS, unit counters, and SAP codes hold exact width without horizontal jitter.",
                },
                {
                  n: "04",
                  title: "Feeds stacks one by one",
                  desc: "Slides incoming detections downward via maxHeight + translateY so updates feel sequential and physical instead of flashing.",
                },
                {
                  n: "05",
                  title: "Compresses bars, elevates video",
                  desc: "Keeps toolbars at 24px–28px height so dual 9:16 camera viewports stay the focal point.",
                },
                {
                  n: "06",
                  title: "Holds projector contrast",
                  desc: "Enforces neutral-700+ secondary ink and #52525b chart ticks so metrics remain sharp from the back of a room.",
                },
              ].map((p) => (
                <div
                  key={p.n}
                  className="bg-white border border-neutral-200 rounded-[6px] p-4"
                >
                  <div className="text-xs font-mono font-bold text-[#ff5e14] mb-1">{p.n}</div>
                  <h3 className="text-sm font-bold text-neutral-950 mb-1">{p.title}</h3>
                  <p className="text-xs text-neutral-700 leading-relaxed">{p.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 3. COLOUR */}
          <section id="colour" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Colour
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {BRAND_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  onClick={() => copyToken(sw.hex)}
                  className="text-left bg-white border border-neutral-200 rounded-[6px] overflow-hidden hover:border-neutral-400 transition-colors cursor-pointer"
                >
                  <div
                    className={`h-14 p-2.5 flex items-end font-mono text-[11px] font-semibold border-b border-neutral-200 ${
                      sw.darkText ? "text-neutral-900" : "text-white"
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  >
                    {sw.hex}
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-bold text-neutral-950">{sw.name}</div>
                    <div className="text-[11px] text-neutral-700 mt-0.5">{sw.role}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SEMANTIC_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  onClick={() => copyToken(sw.hex)}
                  className="text-left bg-white border border-neutral-200 rounded-[6px] overflow-hidden hover:border-neutral-400 transition-colors cursor-pointer"
                >
                  <div
                    className="h-11 p-2.5 flex items-end font-mono text-[11px] font-semibold text-white"
                    style={{ backgroundColor: sw.hex }}
                  >
                    {sw.hex}
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-bold text-neutral-950">{sw.name}</div>
                    <div className="text-[11px] text-neutral-700 mt-0.5">{sw.role}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-2">
              <div className="text-xs font-bold text-neutral-900 uppercase tracking-tight">
                Visual Ratio (65 / 20 / 10 / 5)
              </div>
              <div className="flex h-8 rounded-[4px] overflow-hidden border border-neutral-300 font-mono text-[11px] font-bold">
                <div className="w-[65%] bg-white text-neutral-900 flex items-center justify-center border-r border-neutral-200">
                  65% Cards
                </div>
                <div className="w-[20%] bg-[#f5f5f4] text-neutral-800 flex items-center justify-center border-r border-neutral-200">
                  20% Canvas
                </div>
                <div className="w-[10%] bg-neutral-900 text-white flex items-center justify-center">
                  10% Ink
                </div>
                <div className="w-[5%] bg-[#ff5e14] text-white flex items-center justify-center">
                  5%
                </div>
              </div>
            </div>
          </section>

          {/* 4. TYPOGRAPHY */}
          <section id="type" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Typography
              </h2>
            </div>

            <div className="space-y-2">
              {[
                {
                  role: "KPI Hero Value",
                  spec: "30px / Bold · Geist Mono · tabular-nums",
                  sample: <span className="text-3xl font-bold font-mono tabular-nums text-neutral-950">662</span>,
                },
                {
                  role: "Top Bar Title",
                  spec: "18px / Bold · Geist Mono · Uppercase",
                  sample: (
                    <span className="text-lg font-bold font-mono uppercase tracking-tight text-neutral-950">
                      Production Line <span className="font-medium text-neutral-500">PGTL</span>
                    </span>
                  ),
                },
                {
                  role: "Card Heading",
                  spec: "12px / Bold · Geist Sans · Uppercase",
                  sample: (
                    <span className="text-xs font-bold uppercase tracking-tight text-neutral-900">
                      Part Classes Distribution
                    </span>
                  ),
                },
                {
                  role: "SAP / Class Code",
                  spec: "12px / Semibold · Geist Mono",
                  sample: (
                    <span className="text-xs font-semibold font-mono text-neutral-900">
                      front_20 · SAP-41008292
                    </span>
                  ),
                },
                {
                  role: "Field Label",
                  spec: "9px / Semibold · Geist Mono · Uppercase",
                  sample: (
                    <span className="text-[9px] font-semibold font-mono uppercase tracking-wider text-neutral-600">
                      SAP MATERIAL · FIRST-PASS YIELD
                    </span>
                  ),
                },
              ].map((t) => (
                <div
                  key={t.role}
                  className="bg-white border border-neutral-200 rounded-[4px] px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[150px_220px_1fr] items-center gap-3"
                >
                  <span className="text-xs font-bold text-neutral-900">{t.role}</span>
                  <span className="text-[11px] font-mono text-neutral-600">{t.spec}</span>
                  <div>{t.sample}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. SPACE AND SHAPE */}
          <section id="space" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Space &amp; shape
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-neutral-900 mb-2">4px Grid</div>
                {SPACING_STEPS.map((s) => (
                  <div key={s.token} className="flex items-center gap-3 text-xs font-mono">
                    <span className="w-12 text-neutral-700 font-semibold">{s.token}</span>
                    <div className="h-3 bg-[#ff5e14] rounded-[2px]" style={{ width: `${s.px * 4}px` }} />
                    <span className="text-neutral-700 text-[11px]">{s.label}</span>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-neutral-200 rounded-[6px] p-4">
                <div className="text-xs font-bold uppercase text-neutral-900 mb-3">Corner Radii</div>
                <div className="flex flex-wrap gap-3">
                  {RADII_SPECIMENS.map((r) => (
                    <div key={r.label} className="flex flex-col items-center gap-1 text-center w-20">
                      <div className={`w-16 h-11 bg-neutral-50 border border-neutral-400 ${r.token}`} />
                      <span className="text-[11px] font-mono font-bold text-neutral-900">{r.label}</span>
                      <span className="text-[10px] text-neutral-700 leading-tight">{r.use}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 6. ICONS */}
          <section id="icons" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Icons
              </h2>
              <p className="text-xs text-neutral-700 mt-1">
                31 Lucide icons sized at <code className="font-mono">14px–16px</code> (<code className="font-mono">Aperture</code>, <code className="font-mono">Scan</code>, <code className="font-mono">Video</code>, telemetry, and actions) for fast visual scanning.
              </p>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {ICON_SET.map(({ name, Icon }) => (
                <button
                  key={name}
                  onClick={() => copyToken(name)}
                  className="bg-white border border-neutral-200 hover:border-[#ff5e14] rounded-[4px] p-2.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors group"
                >
                  <Icon className="w-4 h-4 text-neutral-800 group-hover:text-[#ff5e14] transition-colors" />
                  <span className="text-[10px] font-mono text-neutral-700 truncate max-w-full">
                    {name}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 7. MOTION */}
          <section id="motion" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Foundations
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Motion
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1-by-1 Stack Slide */}
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-neutral-950">1-by-1 Stack Expansion</div>
                    <div className="text-[10px] font-mono text-neutral-700">
                      maxHeight 0→200 · y -14→0 · 280ms [0.22,1,0.36,1]
                    </div>
                  </div>
                  <button
                    onClick={handleSimulateStack}
                    className="h-6.5 px-2.5 bg-[#ff5e14] hover:bg-[#e84e05] text-white text-[10px] font-bold uppercase rounded-[4px] cursor-pointer shrink-0 active:scale-98 transition-transform"
                  >
                    Simulate Stack
                  </button>
                </div>

                <div className="bg-neutral-50 border border-neutral-200 rounded-[4px] p-2 max-h-[210px] overflow-hidden">
                  <AnimatePresence initial={false}>
                    {demoStack.map((item, idx) => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: -14, maxHeight: 0 }}
                        animate={{ opacity: 1, y: 0, maxHeight: 120 }}
                        exit={{ opacity: 0, maxHeight: 0 }}
                        transition={{
                          maxHeight: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                          opacity: { duration: 0.22, ease: "easeOut" },
                          y: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                        }}
                        className="overflow-hidden pb-1.5"
                      >
                        <div
                          className={`p-2 border rounded-[4px] text-xs font-mono flex items-center justify-between ${
                            idx === 0
                              ? "bg-white border-[#ff5e14]/70 ring-1 ring-[#ff5e14]/20"
                              : "bg-white border-neutral-200"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {idx === 0 && (
                              <span className="text-[8px] font-bold text-[#ff5e14] bg-orange-50 border border-orange-200 px-1 rounded-[2px]">
                                LATEST
                              </span>
                            )}
                            <span className="font-bold text-neutral-950">{item.part}</span>
                            <span className="text-neutral-600 text-[10px]">{item.cam}</span>
                          </div>
                          <span className="text-neutral-800 font-semibold">{item.conf}</span>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              {/* Card Fade-Up, Radar Pulse & Tactile Press */}
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-3 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-neutral-950">Card Stagger &amp; Signals</div>
                    <div className="text-[10px] font-mono text-neutral-700">
                      y: 6→0 · 200ms · radar-pulse (2s) · active:scale-98
                    </div>
                  </div>
                  <button
                    onClick={() => setMountReplayKey((k) => k + 1)}
                    className="h-6.5 px-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-[10px] font-bold uppercase rounded-[4px] cursor-pointer"
                  >
                    Replay
                  </button>
                </div>

                <div key={mountReplayKey} className="grid grid-cols-2 gap-2">
                  {[0, 1].map((idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.08 }}
                      className="p-2.5 bg-neutral-50 border border-neutral-200 rounded-[4px] text-xs font-mono"
                    >
                      <div className="text-[10px] text-neutral-600">Stagger {idx * 50}ms</div>
                      <div className="font-bold text-neutral-950 mt-0.5">Card #{idx + 1}</div>
                    </motion.div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-neutral-100 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ff5e14] radar-badge inline-block" />
                    <span className="font-mono text-[11px] text-neutral-800">.radar-badge (2s)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#ff5e14] animate-pulse inline-block" />
                    <span className="font-mono text-[11px] text-neutral-800">animate-pulse</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 8. BADGES AND STATUS */}
          <section id="badges" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Badges &amp; status
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-3">
                <div className="text-xs font-bold uppercase text-neutral-900">Severity</div>
                <div className="flex flex-wrap gap-2">
                  <span className="px-2 py-0.5 text-[10px] font-semibold uppercase inline-flex items-center gap-1 border rounded-[3px] bg-red-50 text-red-700 border-red-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                    CRITICAL
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-semibold uppercase inline-flex items-center gap-1 border rounded-[3px] bg-amber-50 text-amber-700 border-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                    WARNING
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-semibold uppercase inline-flex items-center gap-1 border rounded-[3px] bg-neutral-100 text-neutral-800 border-neutral-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-700" />
                    PASS
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-semibold uppercase inline-flex items-center gap-1 border rounded-[3px] bg-blue-50 text-blue-700 border-blue-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    INFO
                  </span>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-3">
                <div className="text-xs font-bold uppercase text-neutral-900">Camera &amp; Line Tags</div>
                <div className="flex flex-wrap items-center gap-2 font-mono">
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-neutral-100 text-neutral-800 border border-neutral-300 rounded-[3px]">
                    24 FPS
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-neutral-100 text-neutral-600 border border-neutral-300 rounded-[3px]">
                    OFFLINE
                  </span>
                  <span className="px-1.5 py-0.5 text-[9px] font-bold bg-neutral-900 text-white rounded-[3px]">
                    FRONT
                  </span>
                  <span className="px-1.5 py-0.5 text-[9px] font-bold text-[#ff5e14] bg-orange-50 border border-orange-200 rounded-[2px]">
                    LATEST
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-white border border-neutral-200 rounded-[3px] inline-flex items-center gap-1 text-neutral-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ff5e14]" />
                    20&quot; Run
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 9. BUTTONS AND ACTIONS */}
          <section id="actions" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Buttons &amp; actions
              </h2>
            </div>

            <div className="bg-white border border-neutral-200 rounded-[6px] p-4 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => {
                  setDemoDetecting(!demoDetecting);
                  showToast(demoDetecting ? "Detection stopped" : "Detection started");
                }}
                className={`h-7 flex items-center gap-1.5 px-3 text-[11px] font-bold uppercase tracking-wider rounded-[4px] cursor-pointer text-white transition-colors ${
                  demoDetecting ? "bg-[#ff5e14] hover:bg-[#e84e05]" : "bg-neutral-900 hover:bg-neutral-800"
                }`}
              >
                {demoDetecting ? (
                  <>
                    <span className="w-2 h-2 bg-white animate-pulse rounded-full" />
                    <span>Stop Detection</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start Detection</span>
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setDemoUndistort(!demoUndistort);
                  showToast(`Undistort: ${!demoUndistort ? "Calibrated" : "Raw"}`);
                }}
                className={`h-7 flex items-center gap-1.5 px-3 text-[11px] font-semibold border rounded-[4px] cursor-pointer transition-colors ${
                  demoUndistort
                    ? "bg-orange-50 border-orange-300 text-[#ff5e14]"
                    : "bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                <Aperture className="w-3.5 h-3.5" />
                <span>Undistort: {demoUndistort ? "Calibrated (1.0)" : "Raw Lens"}</span>
              </button>

              <button
                onClick={() => {
                  setDemoRoi(!demoRoi);
                  showToast(`ROI: ${!demoRoi ? "Active" : "Off"}`);
                }}
                className={`h-7 flex items-center gap-1.5 px-3 text-[11px] font-semibold border rounded-[4px] cursor-pointer transition-colors ${
                  demoRoi
                    ? "bg-orange-50 border-orange-300 text-[#ff5e14]"
                    : "bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                <Scan className="w-3.5 h-3.5" />
                <span>Region of Interest: {demoRoi ? "Active" : "Off"}</span>
              </button>

              <button
                onClick={() => showToast("Exported XLSX")}
                className="h-7 px-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white rounded-[4px] cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Export XLSX</span>
              </button>

              <button
                onClick={() => showToast("Add Mapping toggled")}
                className="h-7 px-2.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-[#ff5e14] hover:bg-[#e55310] text-white rounded-[4px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Mapping</span>
              </button>

              <button
                onClick={() => showToast("Snapshot clicked")}
                className="h-6 px-2 text-[10px] font-semibold uppercase text-[#ff5e14] bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-[3px] cursor-pointer"
              >
                Snapshot
              </button>

              <button
                onClick={() => showToast("Acknowledged")}
                className="h-6 px-2 text-[10px] font-semibold uppercase bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300 rounded-[3px] cursor-pointer"
              >
                Acknowledge
              </button>
            </div>
          </section>

          {/* 10. DOT MATRIX & GRAPHS */}
          <section id="charts" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Dot matrix &amp; graphs
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Clean Dotted Sparklines */}
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-4">
                <div className="text-xs font-bold uppercase text-neutral-900">
                  Dotted Matrix Sparkline (14×7)
                </div>

                <div className="flex items-center justify-between p-3 bg-neutral-50 border border-neutral-200 rounded-[4px]">
                  <div>
                    <div className="text-xl font-bold font-mono text-neutral-950">662</div>
                    <div className="text-[11px] font-mono text-neutral-700">Inspected Units</div>
                  </div>
                  <div className="flex items-end gap-[3px] h-9">
                    {[2, 3, 4, 3, 5, 4, 5, 6, 5, 6, 7, 6, 6, 7].map((h, ci) => (
                      <div key={ci} className="flex flex-col-reverse gap-[3px]">
                        {Array.from({ length: 7 }).map((_, di) => (
                          <span
                            key={di}
                            className={`w-[3px] h-[3px] ${
                              di < h ? "bg-purple-600" : "bg-neutral-200"
                            }`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-neutral-50 border border-neutral-200 rounded-[4px]">
                  <div>
                    <div className="text-xl font-bold font-mono text-neutral-950">5</div>
                    <div className="text-[11px] font-mono text-neutral-700">Pending Review</div>
                  </div>
                  <div className="flex items-end gap-[3px] h-9">
                    {[1, 3, 2, 4, 3, 5, 2, 4, 3, 5, 4, 3, 5, 6].map((h, ci) => (
                      <div key={ci} className="flex flex-col-reverse gap-[3px]">
                        {Array.from({ length: 7 }).map((_, di) => (
                          <span
                            key={di}
                            className={`w-[3px] h-[3px] ${
                              di < h ? "bg-[#ff5e14]" : "bg-neutral-200"
                            }`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Yield Forecast Line & Area Graph */}
              <div className="bg-white border border-neutral-200 rounded-[6px] p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-bold uppercase text-neutral-900">
                    Yield Forecast Line &amp; Area
                  </div>
                  <span className="text-[10px] font-mono text-neutral-700">Target: 98%</span>
                </div>

                <svg viewBox="0 0 440 90" className="w-full">
                  <defs>
                    <linearGradient id="dsActualGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#16a34a" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#16a34a" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[20, 45, 70].map((y) => (
                    <line key={y} x1="32" x2="420" y1={y} y2={y} stroke="#e5e7eb" strokeWidth="0.8" />
                  ))}
                  <line x1="32" x2="420" y1="28" y2="28" stroke="#ff5e14" strokeWidth="0.9" strokeDasharray="4 2" opacity="0.6" />
                  <path
                    d={`M32,66 L80,58 L128,50 L176,44 L224,36 L272,30 L272,74 L32,74 Z`}
                    fill="url(#dsActualGrad)"
                  />
                  <path
                    d={chartActual.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="2"
                  />
                  <path
                    d={chartForecast.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke="#ff5e14"
                    strokeWidth="1.8"
                    strokeDasharray="4 3"
                  />
                  {chartActual.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="#16a34a" stroke="#fff" strokeWidth="1" />
                  ))}
                  {chartForecast.slice(1).map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="2.2" fill="#ff5e14" stroke="#fff" strokeWidth="1" />
                  ))}
                </svg>

                <div className="flex items-center gap-4 text-[11px] font-medium text-neutral-700 mt-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-[2px] bg-emerald-600 inline-block" />
                    Actual
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 border-t-2 border-dashed border-[#ff5e14] inline-block" />
                    Forecast
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 border-t border-dashed border-neutral-500 inline-block" />
                    98% Target
                  </span>
                </div>
              </div>
            </div>

            {/* Pareto & Part Class Bars */}
            <div className="bg-white border border-neutral-200 rounded-[6px] p-4 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase text-neutral-900">Pareto Bars</div>
                {[
                  { label: "Scratch", pct: 44, color: "bg-red-500" },
                  { label: "Dent", pct: 25, color: "bg-blue-600" },
                  { label: "Paint Run / Sag", pct: 19, color: "bg-[#ff5e14]" },
                  { label: "Orange Peel", pct: 12, color: "bg-amber-500" },
                ].map((b) => (
                  <div key={b.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-neutral-900">{b.label}</span>
                      <span className="font-mono text-neutral-700">{b.pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div style={{ width: `${b.pct}%` }} className={`h-full ${b.color} rounded-full`} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase text-neutral-900">Active (20&quot;) vs Done (18&quot;) Bars</div>
                {[
                  { name: "front_20", count: 14, pct: 32, active: true },
                  { name: "base_20", count: 11, pct: 25, active: true },
                  { name: "front_18", count: 79, pct: 14, active: false },
                  { name: "top_18", count: 73, pct: 13, active: false },
                ].map((c) => (
                  <div key={c.name}>
                    <div className="flex justify-between text-[11px] font-mono mb-0.5">
                      <span className={c.active ? "font-semibold text-neutral-950" : "font-medium text-neutral-700"}>
                        {c.name}
                      </span>
                      <span className="font-semibold text-neutral-800">{c.count}</span>
                    </div>
                    <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${c.pct}%` }}
                        className={`h-full rounded-full ${c.active ? "bg-[#ff5e14]" : "bg-neutral-500"}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 11. CARDS AND LISTS */}
          <section id="cards" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Cards &amp; lists
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-neutral-200 p-3.5 rounded-[6px] shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-neutral-800">#FL-00045</span>
                    <span className="text-[10px] font-mono text-neutral-600">10:16:15</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 bg-neutral-900 text-white text-[9px] font-mono rounded-[3px]">
                      FRONT
                    </span>
                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase inline-flex items-center gap-1 border rounded-[3px] bg-red-50 text-red-700 border-red-300">
                      <span className="w-1 h-1 rounded-full bg-red-600" />
                      CRITICAL
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-950 uppercase">DENT</span>
                  <span className="text-xs font-semibold text-[#ff5e14] font-mono">97.4% conf</span>
                </div>
                <div className="mt-2 p-2 bg-neutral-50 border border-neutral-200 grid grid-cols-2 gap-1.5 text-[10px] font-mono rounded-[4px]">
                  <div>
                    <span className="text-[8px] text-neutral-600 uppercase block">SAP MATERIAL</span>
                    <span className="text-neutral-950 font-semibold">SAP-41008450</span>
                  </div>
                  <div>
                    <span className="text-[8px] text-neutral-600 uppercase block">COMPONENT</span>
                    <span className="text-neutral-950 font-semibold">base_20_polar</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 border bg-amber-50/40 border-amber-300 rounded-[6px] flex flex-col justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="p-1.5 border bg-amber-100 text-amber-800 border-amber-300 rounded-[4px]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-medium text-neutral-700">ALT-1083</span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold uppercase border bg-amber-100 text-amber-800 border-amber-300 rounded-[3px]">
                        WARNING
                      </span>
                    </div>
                    <div className="text-xs font-bold text-neutral-950 mt-1 uppercase">
                      Orange Peel Clustering
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => showToast("Alert acknowledged")}
                    className="h-6 px-2.5 text-[10px] font-semibold uppercase bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 rounded-[3px] cursor-pointer"
                  >
                    Acknowledge
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 12. CONTROLS AND INPUTS */}
          <section id="controls" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Controls &amp; inputs
              </h2>
            </div>

            <div className="bg-white border border-neutral-200 rounded-[6px] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="text-[9px] font-mono font-semibold text-neutral-700 uppercase block mb-1">
                  Search Input
                </label>
                <div className="relative">
                  <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
                  <input
                    type="text"
                    placeholder="Filter SAP code..."
                    className="w-full h-7 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[4px]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[9px] font-mono font-semibold text-neutral-700 uppercase block mb-1">
                  Severity Filter
                </label>
                <div className="flex items-center gap-1 bg-neutral-100 p-0.5 border border-neutral-200 rounded-[4px]">
                  {["ALL", "CRITICAL", "WARNING", "PASS"].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setDemoSeverity(sev)}
                      className={`h-5.5 px-2 text-[9px] font-semibold uppercase rounded-[3px] cursor-pointer transition-colors ${
                        demoSeverity === sev
                          ? "bg-[#ff5e14] text-white"
                          : "text-neutral-700 hover:text-neutral-950"
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[9px] font-mono font-semibold text-neutral-700 uppercase block mb-1">
                  Model Select
                </label>
                <select className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[4px]">
                  <option>20&quot; (Active)</option>
                  <option>18&quot; (Done)</option>
                  <option>WINDOW</option>
                </select>
              </div>
            </div>
          </section>

          {/* 13. CAD & TELEMETRY */}
          <section id="telemetry" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Domain
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                CAD parts &amp; telemetry
              </h2>
            </div>

            <div className="bg-white border border-neutral-200 rounded-[6px] p-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {ODU_PARTS.map((p) => {
                  const sel = selectedOdu === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedOdu(p.id)}
                      className={`p-2 border rounded-[4px] text-left cursor-pointer transition-all ${
                        sel
                          ? "border-[#ff5e14] bg-orange-50/40 ring-1 ring-[#ff5e14]/40"
                          : "border-neutral-200 bg-white hover:border-neutral-300"
                      }`}
                    >
                      <div className="text-[10px] font-bold text-neutral-950 uppercase mb-1">
                        {p.label}
                      </div>
                      <div className="h-12 flex items-center justify-center">
                        <OduPartIllustration
                          partId={p.id}
                          selected={sel}
                          hasDefect={p.id === "base"}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200">
                <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-[4px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-neutral-800 uppercase">
                      Booth Temperature
                    </span>
                    <span className="p-1 text-amber-700 bg-amber-50 border border-amber-200 rounded-[3px]">
                      <Thermometer className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="text-lg font-bold font-mono text-neutral-950">22.4 °C</div>
                  <div className="flex justify-between text-[10px] mt-1">
                    <span className="text-neutral-700 font-medium">Target: 22.0 °C ± 1.5</span>
                    <span className="text-emerald-700 font-mono font-semibold">OPTIMAL</span>
                  </div>
                </div>

                <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-[4px]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-neutral-800 uppercase">
                      Relative Humidity
                    </span>
                    <span className="p-1 text-blue-700 bg-blue-50 border border-blue-200 rounded-[3px]">
                      <Droplets className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="text-lg font-bold font-mono text-neutral-950">56.2 %</div>
                  <div className="flex justify-between text-[10px] mt-1">
                    <span className="text-neutral-700 font-medium">Target: 55.0% - 65.0%</span>
                    <span className="text-emerald-700 font-mono font-semibold">OPTIMAL</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 14. EMPTY STATES */}
          <section id="feedback" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Components
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Empty states
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-neutral-950 border border-neutral-800 rounded-[4px] p-5 flex flex-col items-center justify-center text-center gap-2 text-neutral-400">
                <div className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500">
                  <CameraOff className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono font-semibold text-neutral-200 uppercase">
                  Camera Offline
                </span>
              </div>

              <div className="bg-white border border-neutral-200 rounded-[4px] p-5 flex flex-col items-center justify-center text-center gap-1.5">
                <Activity className="w-5 h-5 text-neutral-500 animate-pulse" />
                <span className="text-xs font-bold uppercase text-neutral-800">
                  Awaiting Camera Feeds
                </span>
              </div>
            </div>
          </section>

          {/* 15. SCREEN ANATOMY */}
          <section id="screens" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Reference
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Screen anatomy
              </h2>
            </div>

            <div className="bg-white border border-neutral-300 rounded-[6px] overflow-hidden shadow-xs">
              <div className="grid grid-cols-[120px_1fr] min-h-[220px]">
                <div className="border-r border-neutral-200 p-2.5 bg-white space-y-1.5">
                  <div className="text-[10px] font-bold uppercase pb-2 border-b border-neutral-200">
                    PG PaintShop<span className="text-[#ff5e14]">MES</span>
                  </div>
                  {["Live View", "Analytics", "Defect Logs", "Alerts", "SAP Map"].map((t, i) => (
                    <div
                      key={t}
                      className={`px-2 py-1 text-[9px] font-semibold uppercase rounded-[3px] ${
                        i === 0 ? "bg-[#ff5e14] text-white" : "text-neutral-700 bg-neutral-50"
                      }`}
                    >
                      {t}
                    </div>
                  ))}
                </div>
                <div className="bg-[#fcfcfd] flex flex-col">
                  <div className="px-3 py-2 border-b border-neutral-200 bg-white text-[10px] font-mono font-bold uppercase">
                    Production Line <span className="text-neutral-600">PGTL</span>
                  </div>
                  <div className="p-3 grid grid-cols-3 gap-2 flex-1">
                    <div className="bg-neutral-900 rounded-[4px] p-2 text-[9px] font-mono text-neutral-300 flex items-center justify-center">
                      CAM 1 · 9:16
                    </div>
                    <div className="bg-neutral-900 rounded-[4px] p-2 text-[9px] font-mono text-neutral-300 flex items-center justify-center">
                      CAM 2 · 9:16
                    </div>
                    <div className="bg-white border border-neutral-300 rounded-[4px] p-2 text-[9px] font-mono text-neutral-800 space-y-1.5">
                      <div className="font-bold uppercase">Detection Stack</div>
                      <div className="p-1 border border-[#ff5e14] rounded-[2px]">front_20 · LATEST</div>
                      <div className="p-1 border border-neutral-200 rounded-[2px]">base_20</div>
                      <div className="p-1 border border-neutral-200 rounded-[2px]">valve_20</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 16. DO AND DO NOT */}
          <section id="rules" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Rules
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Do and do not
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-emerald-200 rounded-[6px] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-emerald-800">✓ Do</div>
                <ul className="text-xs text-neutral-800 space-y-1.5 list-disc pl-4">
                  <li>Keep cards <code className="font-mono">#ffffff</code> over <code className="font-mono">#fcfcfd</code> canvas.</li>
                  <li>Use <code className="font-mono">Geist Mono tabular-nums</code> for counts &amp; SAP codes.</li>
                  <li>Keep <code className="font-mono">LiveViewSection</code> mounted across tabs.</li>
                  <li>Use <code className="font-mono">neutral-700+</code> on analytics labels for projectors.</li>
                </ul>
              </div>

              <div className="bg-white border border-red-200 rounded-[6px] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-red-800">✕ Do not</div>
                <ul className="text-xs text-neutral-800 space-y-1.5 list-disc pl-4">
                  <li>Never pair CSS <code className="font-mono">transition-all</code> with Framer <code className="font-mono">layout</code>.</li>
                  <li>Never show <code className="font-mono">µm</code> coating thickness or unverified defect images.</li>
                  <li>Never mutate logs or counts on Snapshot clicks.</li>
                  <li>Never use faint <code className="font-mono">neutral-400</code> on chart axes.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* 17. CODE HANDOFF */}
          <section id="handoff" className="scroll-mt-8 space-y-4">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#ff5e14]">
                Handoff
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 mt-0.5">
                Code handoff
              </h2>
            </div>

            <div className="bg-white border border-neutral-200 rounded-[6px] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 font-mono text-[10px] uppercase text-neutral-700">
                  <tr>
                    <th className="py-2.5 px-3.5">Token</th>
                    <th className="py-2.5 px-3.5">Value</th>
                    <th className="py-2.5 px-3.5">Tailwind Class</th>
                    <th className="py-2.5 px-3.5">CSS Variable / Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-mono">
                  {[
                    { tok: "Brand Orange", val: "#ff5e14", tw: "bg-[#ff5e14]", css: "--primary-orange" },
                    { tok: "Orange Hover", val: "#e84e05", tw: "hover:bg-[#e84e05]", css: "--primary-orange-hover" },
                    { tok: "App Canvas", val: "#fcfcfd", tw: "bg-[#fcfcfd]", css: "Viewport background" },
                    { tok: "Card Surface", val: "#ffffff", tw: "bg-white border-neutral-200", css: "Primary card" },
                    { tok: "Card Radius", val: "6px", tw: "rounded-[6px]", css: "Outer cards" },
                    { tok: "Control Radius", val: "4px", tw: "rounded-[4px]", css: "Buttons & inputs" },
                    { tok: "Display Font", val: "Geist", tw: "font-sans", css: "--font-geist-sans" },
                    { tok: "Telemetry Font", val: "Geist Mono", tw: "font-mono tabular-nums", css: "--font-geist-mono" },
                  ].map((row) => (
                    <tr key={row.tok} className="hover:bg-neutral-50">
                      <td className="py-2.5 px-3.5 font-sans font-semibold text-neutral-950">{row.tok}</td>
                      <td className="py-2.5 px-3.5 text-neutral-800">{row.val}</td>
                      <td className="py-2.5 px-3.5">
                        <button
                          onClick={() => copyToken(row.tw)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-[3px] text-neutral-900 cursor-pointer"
                        >
                          <span>{row.tw}</span>
                          <Copy className="w-2.5 h-2.5 text-neutral-600" />
                        </button>
                      </td>
                      <td className="py-2.5 px-3.5 text-neutral-700">{row.css}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
