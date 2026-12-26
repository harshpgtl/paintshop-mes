"use client";

import React, { useEffect, useRef } from "react";

interface PartSpec {
  k: "top" | "base" | "polar" | "valve";
  s: number;
  det: number;
  n: string;
  c: string;
  sc?: number;
  bw?: number;
  bh?: number;
}

interface PartElements {
  p: SVGGElement;
  b: SVGGElement;
  br: SVGRectElement;
  tk: SVGPathElement;
  lb: SVGGElement;
  lr: SVGRectElement;
  nm: SVGTSpanElement;
  cf: SVGTSpanElement;
  lt: SVGTextElement;
  last: string;
  w?: number;
}

const WHITE_BRACKET: readonly [number, number, number] = [255, 255, 255];
const AMBER_BRACKET: readonly [number, number, number] = [254, 240, 138];
const OR: readonly [number, number, number] = [255, 94, 20];
const EM: readonly [number, number, number] = [5, 150, 105];
const AM: readonly [number, number, number] = [217, 119, 6];
const SLATE_INK: readonly [number, number, number] = [15, 23, 42];
const V = 0.3;
const MONO = "ui-monospace, monospace";

function clamp(v: number, a = 0, b = 1): number {
  return Math.min(b, Math.max(a, v));
}

function P(t: number, a: number, b: number): number {
  return clamp((t - a) / (b - a));
}

function easeOut(x: number): number {
  let a = 0;
  let b = 1;
  let t = x;
  for (let i = 0; i < 18; i += 1) {
    t = (a + b) / 2;
    const fx = 3 * (1 - t) * (1 - t) * t * 0.22 + 3 * (1 - t) * t * t * 0.36 + t * t * t;
    if (fx < x) a = t;
    else b = t;
  }
  return 3 * (1 - t) * (1 - t) * t + 3 * (1 - t) * t * t + t * t * t;
}

function mixColor(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  k: number
): string {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",")})`;
}

function buildSceneMarkup(): { html: string; parts: PartSpec[] } {
  const shapes: Record<"top" | "base" | "polar", (f: string) => string> = {
    top: (f) => `<rect x="-100" y="-55" width="200" height="110" rx="8" ${f}/>`,
    base: (f) => `<path d="M-112,-20H-90V-55H90V-20H112V55H-112Z" ${f}/>`,
    polar: (f) => `<rect x="-100" y="-55" width="200" height="110" rx="26" ${f}/>`,
  };
  const fills: Record<"top" | "base" | "polar", string> = {
    top: "url(#lpc-gC)",
    base: "url(#lpc-gS)",
    polar: "url(#lpc-gP)",
  };
  const detail: Record<"top" | "base" | "polar", string> = {
    top: `<rect x="-84" y="-39" width="168" height="78" rx="4" fill="none" stroke="#64748B" stroke-opacity=".55" stroke-width="2"/><g fill="#64748B"><circle cx="-92" cy="-47" r="4"/><circle cx="92" cy="-47" r="4"/><circle cx="-92" cy="47" r="4"/><circle cx="92" cy="47" r="4"/></g>`,
    base: `<path d="M-90,-20H90" stroke="#475569" stroke-opacity=".45" stroke-width="3"/><rect x="-60" y="2" width="120" height="30" rx="6" fill="none" stroke="#475569" stroke-opacity=".5" stroke-width="2"/><circle cx="-101" cy="20" r="6" fill="#475569"/><circle cx="101" cy="20" r="6" fill="#475569"/>`,
    polar: `<g fill="none" stroke="#94A3B8" stroke-width="4" stroke-linecap="round"><path d="M-62,-30Q0,-46 62,-30"/><path d="M-62,-12Q0,-28 62,-12"/><path d="M-62,6Q0,-10 62,6"/><path d="M-62,24Q0,8 62,24"/></g><circle cx="-84" cy="0" r="5" fill="#94A3B8"/><circle cx="84" cy="0" r="5" fill="#94A3B8"/>`,
  };
  const hang = `<path d="M0,-230V-84" stroke="rgba(255,255,255,0.85)" stroke-width="5"/><circle cx="0" cy="-225" r="15" fill="#FFFFFF" stroke="#0F172A" stroke-opacity=".25" stroke-width="4"/><path d="M-42,-56L0,-88L42,-56" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="5" stroke-linejoin="round"/>`;
  const body = (k: "top" | "base" | "polar"): string =>
    shapes[k](`fill="${fills[k]}" stroke="#FFFFFF" stroke-width="2.2"`) +
    detail[k] +
    shapes[k](`fill="url(#lpc-sh)"`);
  const plate = (y: number): string =>
    `<g transform="translate(0 ${y})"><path d="M-42,-8L-31,-18H42V18H-42Z" fill="url(#lpc-gS)" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/><rect x="2" y="-12" width="34" height="24" rx="3" fill="none" stroke="#475569" stroke-opacity=".55" stroke-width="1.5"/><circle cx="12" cy="-4.5" r="4" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.5"/><circle cx="12" cy="5.5" r="4" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.5"/><path d="M-42,-8L-31,-18H42V18H-42Z" fill="url(#lpc-sh)"/></g>`;
  const partSvg = (k: PartSpec["k"]): string =>
    k === "valve"
      ? `<path d="M0,-230V96" stroke="rgba(255,255,255,0.85)" stroke-width="5"/><circle cx="0" cy="-225" r="15" fill="#FFFFFF" stroke="#0F172A" stroke-opacity=".25" stroke-width="4"/><circle cx="0" cy="104" r="9" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="4"/>` +
        [-63, -21, 21, 63].map((y) => plate(y)).join("")
      : hang + body(k);

  const parts: PartSpec[] = [
    { k: "top", s: 0, det: 2000, n: "top 20", c: "0.96" },
    { k: "base", s: 1000, det: 3000, n: "base 18", c: "0.94", sc: 0.9, bw: 115, bh: 74 },
    { k: "polar", s: 2000, det: 4000, n: "base 20 polar", c: "0.97" },
    { k: "polar", s: 6700, det: 7200, n: "base 18", c: "0.78", sc: 0.9, bw: 115, bh: 74 },
    { k: "valve", s: 3000, det: 5000, n: "valve plate ×4", c: "0.95", bw: 100, bh: 92 },
  ];

  let h = `<defs>
<linearGradient id="lpc-rl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#E2E8F0"/><stop offset="1" stop-color="#CBD5E1"/></linearGradient>
<linearGradient id="lpc-gC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E2E8F0"/></linearGradient>
<linearGradient id="lpc-gP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F1F5F9"/></linearGradient>
<linearGradient id="lpc-gS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1F5F9"/><stop offset="1" stop-color="#CBD5E1"/></linearGradient>
<linearGradient id="lpc-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0F172A" stop-opacity=".08"/></linearGradient>
<filter id="lpc-drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#7C2D12" flood-opacity="0.22"/></filter></defs>
<path d="M450,200V720M1500,200V720" stroke="#FFFFFF" stroke-opacity=".22" stroke-dasharray="10 10"/>
<path id="lpc-trg" d="M1000,270V700" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="12 8"/>
<rect y="235" width="1600" height="22" fill="url(#lpc-rl)"/><path d="M0,240H1600" stroke="#FFFFFF" stroke-opacity=".85"/>
<path id="lpc-rt" d="M0,248H1600" stroke="#EA580C" stroke-opacity=".45" stroke-width="8" stroke-dasharray="6 54"/>`;

  parts.forEach((p, i) => {
    h += `<g id="lpc-p${i}" filter="url(#lpc-drop)">${partSvg(p.k)}</g>`;
  });
  parts.forEach((p, i) => {
    h += `<g id="lpc-b${i}" opacity="0"><rect class="br" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2" y="-82" height="164" rx="4"/><path class="tk" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round"/>
<g class="lb"><rect class="lr" y="-134" height="40" rx="20" fill="#0F172A" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/><text class="lt" y="-107" font-size="23" font-weight="600" fill="#FFFFFF" font-family="Inter,-apple-system,sans-serif"><tspan class="nm"></tspan><tspan class="cf" font-family="${MONO}" fill="#FDBA74"></tspan></text></g></g>`;
  });

  return { html: h, parts };
}

/**
 * Borderless full-bleed PaintShopMES animation flowing directly on the orange canvas through live conveyor counting, shift XLSX export, and pass-rate analytics.
 */
export default function LiveLinePreviewCard(): React.ReactElement {
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = cardRef.current;
    if (!root) return;

    const q = <T extends Element>(sel: string): T | null => root.querySelector<T>(sel);
    const svg = q<SVGSVGElement>("#lpc-svg");
    if (!svg) return;

    const { html, parts } = buildSceneMarkup();
    svg.innerHTML = html;

    const els: PartElements[] = parts
      .map((_, i) => {
        const p = q<SVGGElement>(`#lpc-p${i}`);
        const b = q<SVGGElement>(`#lpc-b${i}`);
        if (!p || !b) return null;
        return {
          p,
          b,
          br: b.querySelector(".br") as SVGRectElement,
          tk: b.querySelector(".tk") as SVGPathElement,
          lb: b.querySelector(".lb") as SVGGElement,
          lr: b.querySelector(".lr") as SVGRectElement,
          nm: b.querySelector(".nm") as SVGTSpanElement,
          cf: b.querySelector(".cf") as SVGTSpanElement,
          lt: b.querySelector(".lt") as SVGTextElement,
          last: "",
        };
      })
      .filter((item): item is PartElements => item !== null);

    const cross = [3833, 4833, 5833, 6833];
    const ev = [3833, 4833, 5833, 6833, 7200, 8000];
    const rowEv = [[3833], [4833, 7200, 8000], [5833], [8000], [6833]];

    const sc = q<HTMLDivElement>("#lpc-scene");
    const rep = q<HTMLDivElement>("#lpc-rep");
    const sheet = q<HTMLDivElement>("#lpc-sheet");
    const btn = q<HTMLDivElement>("#lpc-btn");
    const bdg = q<HTMLDivElement>("#lpc-bdg");
    const rip = q<HTMLElement>("#lpc-rip");
    const cur = q<SVGSVGElement>("#lpc-cur");
    const toast = q<HTMLDivElement>("#lpc-toast");
    const rt = q<SVGPathElement>("#lpc-rt");
    const trg = q<SVGPathElement>("#lpc-trg");
    const cn = q<HTMLDivElement>("#lpc-cn");
    const tg = q<HTMLElement>("#lpc-tg");
    const tx = q<HTMLElement>("#lpc-tx");
    const dl = q<HTMLDivElement>("#lpc-dl");
    const anaEl = q<HTMLDivElement>("#lpc-ana");
    const acEl = q<HTMLDivElement>(".lpc-ac");
    const avEl = q<HTMLDivElement>("#lpc-av");
    const adEl = q<HTMLDivElement>("#lpc-ad");
    const clEl = q<SVGPathElement>("#lpc-cl");
    const caEl = q<SVGPathElement>("#lpc-ca");
    const capEl = q<HTMLDivElement>("#lpc-cap");
    const rows = Array.from(root.querySelectorAll<HTMLDivElement>(".lpc-rr"));

    const pts = [80, 72, 76, 58, 66, 52, 60, 40, 48, 30, 36, 22]
      .map((y, i) => `${((i * 400) / 11).toFixed(1)},${y}`)
      .join("L");
    if (clEl) clEl.setAttribute("d", `M${pts}`);
    if (caEl) caEl.setAttribute("d", `M${pts}L400,106L0,106Z`);

    const renderScene = (t: number): void => {
      if (rt) rt.style.strokeDashoffset = String(-((t * V) % 60));
      if (trg) {
        trg.setAttribute(
          "stroke-opacity",
          String(0.55 + 0.45 * Math.max(...cross.map((c) => 1 - P(t, c, c + 500))))
        );
      }

      els.forEach((e, i) => {
        const p = parts[i];
        const x = -150 + V * (t - p.s);
        e.p.setAttribute(
          "transform",
          `translate(${x} 470) rotate(${Math.sin(t / 420 + i * 1.7) * 1.1} 0 -225) translate(0 -225) scale(${p.sc || 1}) translate(0 225)`
        );
        const k = easeOut(P(t, p.det, p.det + 420));
        const op = P(t, p.det, p.det + 160) * (1 - P(x, 1450, 1560));
        if (op <= 0) {
          e.b.setAttribute("opacity", "0");
          return;
        }
        let col: readonly [number, number, number] = WHITE_BRACKET;
        let n = p.n;
        let cf = p.c;
        if (i === 3) {
          const m = P(t, 8000, 8600);
          col = [
            WHITE_BRACKET[0] + (AMBER_BRACKET[0] - WHITE_BRACKET[0]) * m,
            WHITE_BRACKET[1] + (AMBER_BRACKET[1] - WHITE_BRACKET[1]) * m,
            WHITE_BRACKET[2] + (AMBER_BRACKET[2] - WHITE_BRACKET[2]) * m,
          ];
          if (t >= 8000) {
            n = "base 18 polar";
            cf = "0.95";
          }
        }
        const cs = `rgb(${col.map(Math.round).join(",")})`;
        const H = p.bh || 82;
        const xr = p.bw || 125;
        const xl = Math.max(-xr, 8 - x);
        const s = 1.3 - 0.3 * k;
        const pulse = i === 3 ? 1 + 0.1 * Math.sin(P(t, 8000, 8700) * Math.PI) : 1;

        e.b.setAttribute("opacity", String(op));
        e.b.setAttribute(
          "transform",
          `translate(${x} ${470 - (1 - (p.sc || 1)) * 225}) scale(${s * pulse})`
        );
        e.br.setAttribute("x", String(xl));
        e.br.setAttribute("y", String(-H));
        e.br.setAttribute("height", String(2 * H));
        e.br.setAttribute("width", String(xr - xl));
        e.br.setAttribute("fill-opacity", String(0.1 + 0.16 * (1 - k)));
        e.br.setAttribute("stroke", cs);
        e.br.setAttribute("fill", cs);
        e.tk.setAttribute(
          "d",
          `M${xl - 4},${-H + 24}V${-H - 4}H${xl + 24}M${xr - 24},${-H - 4}H${xr + 4}V${-H + 24}M${xr + 4},${H - 24}V${H + 4}H${xr - 24}M${xl + 24},${H + 4}H${xl - 4}V${H - 24}`
        );
        e.tk.setAttribute("stroke", cs);

        const key = n + cf;
        if (e.last !== key) {
          e.last = key;
          e.nm.textContent = n;
          e.cf.textContent = ` · ${cf}`;
          try {
            e.w = e.lt.getComputedTextLength() + 36;
          } catch {
            e.w = 200;
          }
        }
        const lo = P(t, Math.max(p.det, 4000), Math.max(p.det, 4000) + 300);
        e.lb.setAttribute("opacity", String(lo));
        e.lb.setAttribute("transform", `translate(${xl} ${(1 - easeOut(lo)) * 10})`);
        e.lr.setAttribute("width", String(e.w || 200));
        e.lr.setAttribute("y", String(-H - 52));
        e.lt.setAttribute("y", String(-H - 25));
        e.lr.setAttribute("stroke", cs);
        e.lt.setAttribute("x", "18");
      });

      const lc = (a: number[]): number => a.filter((v) => v <= t).length;
      const top = lc([3833]);
      const base = lc([4833]) + (t >= 7200 && t < 8000 ? 1 : 0);
      const pol = lc([5833]);
      const p18 = t >= 8000 ? 1 : 0;
      const vp = t >= 6833 ? 4 : 0;
      const tot = top + base + pol + p18 + vp;

      if (cn) {
        cn.textContent = String(tot);
        const le = Math.max(0, ...ev.filter((v) => v <= t));
        cn.style.transform = `scale(${1 + 0.28 * (1 - easeOut(P(t, le, le + 450)))})`;
      }

      [top, base, pol, p18, vp].forEach((v, i) => {
        const r = q<HTMLElement>(`#lpc-r${i}`);
        if (!r) return;
        const l = Math.max(0, ...rowEv[i].filter((val) => val <= t));
        const f = 1 - P(t, l, l + 1400);
        r.textContent = String(v);
        r.style.color = mixColor(SLATE_INK, OR, f);
      });

      const to = P(t, 7200, 7500) * (1 - P(t, 9700, 10000));
      const amb = P(t, 8000, 8600);
      const sw = t >= 8250;
      const dip = Math.min(1, Math.abs(t - 8250) / 250);
      const tc = mixColor(EM, AM, amb);

      if (toast) {
        toast.style.opacity = String(to);
        toast.style.transform = `translateX(-50%) translateY(${(1 - easeOut(P(t, 7200, 7500))) * 14}px)`;
        toast.style.borderColor = tc;
        toast.style.background = "#FFFFFF";
        toast.style.setProperty("--d", String(dip));
      }
      if (tg) {
        tg.textContent = sw ? "[REVISED]" : "[CONFIRMED]";
        tg.style.color = tc;
      }
      if (tx) {
        tx.textContent = sw ? "base 18 → base 18 polar" : "base 18 · +1";
        tx.style.opacity = String(t > 8000 && t < 8500 ? dip : 1);
      }
    };

    const renderReport = (t: number): void => {
      const p = easeOut(P(t, 10000, 10550));
      const o = p * (1 - P(t, 12600, 12900));
      if (rep) {
        rep.style.visibility = o > 0 ? "visible" : "hidden";
        rep.style.opacity = String(o);
      }
      if (sheet) {
        sheet.style.transform = `translateY(${(1 - p) * 26}px)`;
      }
      rows.forEach((r, i) => {
        const qVal = easeOut(P(t, 10200 + i * 70, 10600 + i * 70));
        r.style.opacity = String(qVal);
        r.style.transform = `translateY(${(1 - qVal) * 10}px)`;
      });
      if (sheet && dl && btn && cur && rip && bdg) {
        const W = root.offsetWidth;
        const H = root.offsetHeight;
        const targetX = sheet.offsetLeft + dl.offsetLeft + btn.offsetLeft + btn.offsetWidth * 0.55;
        const targetY = sheet.offsetTop + dl.offsetTop + btn.offsetTop + btn.offsetHeight * 0.55;
        const m = easeOut(P(t, 10400, 11000));
        const sx = W * 0.84;
        const sy = H * 0.16;
        const arc = Math.sin(m * Math.PI) * H * 0.04;
        cur.style.opacity = String(P(t, 10400, 10550) * (1 - P(t, 11300, 11450)));
        cur.style.transform = `translate(${sx + (targetX - sx) * m}px,${sy + (targetY - sy) * m - arc}px) scale(${1 - 0.15 * Math.sin(P(t, 11000, 11130) * Math.PI)})`;
        const pr = Math.sin(P(t, 11000, 11130) * Math.PI);
        btn.style.transform = `scale(${1 - 0.04 * pr})`;
        btn.style.opacity = String(1 - P(t, 11080, 11210));
        const rp = P(t, 11000, 11450);
        rip.style.opacity = rp > 0 && rp < 1 ? String(0.55 * (1 - rp)) : "0";
        rip.style.transform = `scale(${1 + rp * 9})`;
        const bq = easeOut(P(t, 11150, 11330));
        bdg.style.opacity = String(bq);
        bdg.style.transform = `scale(${0.92 + 0.08 * bq})`;
      }
    };

    const renderAnalytics = (t: number): void => {
      const a = easeOut(P(t, 12600, 12900)) * (1 - P(t, 15700, 16000));
      if (anaEl) {
        anaEl.style.opacity = String(a);
        anaEl.style.visibility = a > 0 ? "visible" : "hidden";
      }
      if (a <= 0) return;
      if (acEl) {
        acEl.style.transform = `translateY(${(1 - easeOut(P(t, 12600, 13000))) * 24}px)`;
      }
      if (avEl) {
        avEl.textContent = `${(97.6 * easeOut(P(t, 12800, 13500))).toFixed(1)}%`;
      }
      if (adEl) {
        adEl.style.opacity = String(P(t, 13300, 13500));
      }
      if (clEl) {
        clEl.style.strokeDashoffset = String(1 - easeOut(P(t, 12900, 13800)));
      }
      if (caEl) {
        caEl.style.opacity = String(P(t, 13300, 13900));
      }
      if (capEl) {
        const c = easeOut(P(t, 13700, 14100));
        capEl.style.opacity = String(c);
        capEl.style.transform = `translateY(${(1 - c) * 10}px)`;
      }
    };

    const startTime = performance.now();
    let frameId = 0;

    const tick = (): void => {
      const t = (performance.now() - startTime) % 16000;
      const so =
        t < 10000
          ? 1
          : t < 10500
          ? 1 - easeOut(P(t, 10000, 10500))
          : t < 15700
          ? 0
          : easeOut(P(t, 15700, 16000));

      if (sc) {
        sc.style.opacity = String(so);
        sc.style.visibility = so > 0 ? "visible" : "hidden";
      }
      if (so > 0) {
        renderScene(t >= 10500 ? 0 : t);
      }
      renderReport(t);
      renderAnalytics(t);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      className="lpc-card relative w-full aspect-video overflow-visible bg-transparent"
      style={{ containerType: "inline-size" }}
    >
      <style>{`
        .lpc-card * { box-sizing: border-box; }
        .lpc-mono { font-family: ui-monospace, monospace; }
        .lpc-scene, .lpc-rep, .lpc-ana { position: absolute; inset: 0; }
        .lpc-scene svg { width: 100%; height: 100%; display: block; overflow: visible; }
        .lpc-glass { background: #FFFFFF; box-shadow: 0 1.4cqw 3.2cqw -0.8cqw rgba(120,35,0,0.28); }
        .lpc-cnt { position: absolute; right: 4.5cqw; top: 2.2cqw; width: 19cqw; padding: 1.3cqw 1.6cqw; border-radius: 1.2cqw; color: #0F172A; }
        .lpc-cl { font: 600 1cqw ui-monospace, monospace; letter-spacing: 0.12em; color: #64748B; }
        .lpc-cn { font: 700 4.2cqw/1.1 Inter, sans-serif; margin: 0.2cqw 0 0.6cqw; color: #0F172A; transform-origin: left center; }
        .lpc-rw { display: flex; justify-content: space-between; font: 500 1.08cqw/1.65 ui-monospace, monospace; color: #475569; border-top: 1px solid #E2E8F0; }
        .lpc-toast { position: absolute; left: 50%; bottom: 5.5cqw; transform: translateX(-50%); padding: 0.85cqw 1.8cqw; border-radius: 99px; font: 500 1.5cqw ui-monospace, monospace; color: #0F172A; white-space: nowrap; opacity: 0; border-width: 1.5px; border-style: solid; box-shadow: 0 1.2cqw 2.8cqw -0.6cqw rgba(120,35,0,0.26); }
        .lpc-toast b { margin-right: 0.8cqw; }
        .lpc-rep { display: flex; align-items: center; justify-content: center; opacity: 0; visibility: hidden; }
        .lpc-sheet { position: relative; width: 82%; background: #fff; border-radius: 1.6cqw; padding: 2.5cqw 3cqw; box-shadow: 0 2.4cqw 5.5cqw -1.4cqw rgba(120,35,0,0.34); color: #0F172A; }
        .lpc-sh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.4cqw; }
        .lpc-sh h2 { margin: 0; font: 700 2.2cqw Inter, sans-serif; }
        .lpc-tr { display: grid; grid-template-columns: 2.2fr 1.6fr 1.6fr 1fr; align-items: center; height: 3.5cqw; border-bottom: 1px solid #E2E8F0; font-size: 1.45cqw; }
        .lpc-tr.h { height: 3cqw; font: 600 1.05cqw ui-monospace, monospace; letter-spacing: 0.1em; color: #64748B; text-transform: uppercase; }
        .lpc-tr > :last-child { text-align: right; font: 700 1.55cqw ui-monospace, monospace; }
        .lpc-tr.tot { border-bottom: none; font-size: 1.55cqw; }
        .lpc-sw { display: inline-block; width: 1.1cqw; height: 1.1cqw; border-radius: 50%; margin-right: 0.7cqw; vertical-align: -0.15cqw; border: 1px solid #CBD5E1; }
        .lpc-dl { position: relative; display: flex; justify-content: space-between; align-items: center; margin-top: 1.6cqw; height: 4cqw; }
        .lpc-btn, .lpc-bdg { position: absolute; right: 0; top: 0; height: 4cqw; display: flex; align-items: center; padding: 0 2cqw; border-radius: 0.9cqw; font: 600 1.4cqw Inter, sans-serif; white-space: nowrap; }
        .lpc-btn { background: #FF5E14; color: #fff; overflow: hidden; box-shadow: 0 0.5cqw 1.4cqw -0.4cqw rgba(255,94,20,0.55); }
        .lpc-rip { position: absolute; width: 3cqw; height: 3cqw; border-radius: 50%; background: rgba(255,255,255,0.55); left: 50%; top: 50%; margin: -1.5cqw 0 0 -1.5cqw; opacity: 0; }
        .lpc-bdg { background: #ECFDF5; color: #047857; border: 1.5px solid #10B981; opacity: 0; }
        .lpc-cur { position: absolute; left: 0; top: 0; width: 2.3cqw; opacity: 0; filter: drop-shadow(0 0.2cqw 0.3cqw rgba(0,0,0,0.25)); pointer-events: none; }
        .lpc-ana { opacity: 0; visibility: hidden; }
        .lpc-ac { position: absolute; left: 50%; top: 50%; margin: -17cqw 0 0 -31cqw; width: 62cqw; background: #fff; border-radius: 1.8cqw; padding: 2.8cqw; box-shadow: 0 2.4cqw 5.5cqw -1.4cqw rgba(120,35,0,0.34); color: #0F172A; }
        .lpc-al { font: 600 1.15cqw ui-monospace, monospace; letter-spacing: 0.1em; color: #64748B; }
        .lpc-ai { position: absolute; right: 2.8cqw; top: 2.8cqw; width: 3.8cqw; height: 3.8cqw; border-radius: 0.85cqw; background: #0F172A; padding: 0.85cqw; }
        .lpc-av { font: 700 4.8cqw/1.15 Inter, sans-serif; margin: 1cqw 0 0.2cqw; }
        .lpc-ad { font: 500 1.35cqw Inter, sans-serif; color: #059669; opacity: 0; }
        .lpc-ch { display: flex; gap: 0.65cqw; margin: 1.4cqw 0 1.2cqw; }
        .lpc-ch b { font: 600 1.1cqw ui-monospace, monospace; padding: 0.5cqw 1.05cqw; border-radius: 0.6cqw; background: #F1F5F9; color: #475569; }
        .lpc-ch b.on { background: #0F172A; color: #fff; }
        .lpc-cs { width: 100%; display: block; }
        .lpc-cap { position: absolute; right: -4cqw; bottom: -2.8cqw; width: 26cqw; background: #FFFFFF; color: #0F172A; border-radius: 1cqw; padding: 1.2cqw 1.5cqw; font: 500 1.25cqw/1.4 Inter, sans-serif; box-shadow: 0 1.4cqw 3.2cqw -0.8cqw rgba(120,35,0,0.28); opacity: 0; }
      `}</style>

      <div id="lpc-scene" className="lpc-scene">
        <svg id="lpc-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" />
        <div className="lpc-cnt lpc-glass">
          <div className="lpc-cl">PARTS COUNTED</div>
          <div className="lpc-cn" id="lpc-cn">
            0
          </div>
          <div className="lpc-rw">
            <span>top 20</span>
            <b id="lpc-r0">0</b>
          </div>
          <div className="lpc-rw">
            <span>base 18</span>
            <b id="lpc-r1">0</b>
          </div>
          <div className="lpc-rw">
            <span>base 20 polar</span>
            <b id="lpc-r2">0</b>
          </div>
          <div className="lpc-rw">
            <span>base 18 polar</span>
            <b id="lpc-r3">0</b>
          </div>
          <div className="lpc-rw">
            <span>valve plate</span>
            <b id="lpc-r4">0</b>
          </div>
        </div>
        <div className="lpc-toast" id="lpc-toast">
          <b id="lpc-tg" />
          <span id="lpc-tx" />
        </div>
      </div>

      <div id="lpc-rep" className="lpc-rep">
        <div className="lpc-sheet" id="lpc-sheet">
          <div className="lpc-sh">
            <h2>Shift Summary</h2>
          </div>
          <div className="lpc-tr h">
            <div>Part Type</div>
            <div>Color</div>
            <div>SAP Code</div>
            <div>Auto-Logged Qty</div>
          </div>
          <div className="lpc-tr lpc-rr lpc-mono">
            <div style={{ fontFamily: "Inter,sans-serif", fontWeight: 600 }}>top 20</div>
            <div style={{ fontFamily: "Inter,sans-serif" }}>
              <i className="lpc-sw" style={{ background: "#E2E8F0" }} />
              Cool White
            </div>
            <div>SAP-10020</div>
            <div>1</div>
          </div>
          <div className="lpc-tr lpc-rr lpc-mono">
            <div style={{ fontFamily: "Inter,sans-serif", fontWeight: 600 }}>base 18</div>
            <div style={{ fontFamily: "Inter,sans-serif" }}>
              <i className="lpc-sw" style={{ background: "#64748B" }} />
              Slate Grey
            </div>
            <div>SAP-10021</div>
            <div>1</div>
          </div>
          <div className="lpc-tr lpc-rr lpc-mono">
            <div style={{ fontFamily: "Inter,sans-serif", fontWeight: 600 }}>base 20 polar</div>
            <div style={{ fontFamily: "Inter,sans-serif" }}>
              <i className="lpc-sw" style={{ background: "#fff" }} />
              Polar White
            </div>
            <div>SAP-10022</div>
            <div>1</div>
          </div>
          <div className="lpc-tr lpc-rr lpc-mono">
            <div style={{ fontFamily: "Inter,sans-serif", fontWeight: 600 }}>base 18 polar</div>
            <div style={{ fontFamily: "Inter,sans-serif" }}>
              <i className="lpc-sw" style={{ background: "#fff" }} />
              Polar White
            </div>
            <div>SAP-10024</div>
            <div>1</div>
          </div>
          <div className="lpc-tr lpc-rr lpc-mono">
            <div style={{ fontFamily: "Inter,sans-serif", fontWeight: 600 }}>valve plate</div>
            <div style={{ fontFamily: "Inter,sans-serif" }}>
              <i className="lpc-sw" style={{ background: "#64748B" }} />
              Slate Grey
            </div>
            <div>SAP-10023</div>
            <div>4</div>
          </div>
          <div className="lpc-tr lpc-rr tot">
            <div style={{ fontWeight: 700 }}>Total</div>
            <div />
            <div />
            <div>8</div>
          </div>
          <div className="lpc-dl" id="lpc-dl">
            <div id="lpc-btn" className="lpc-btn">
              Download .XLSX
              <i id="lpc-rip" className="lpc-rip" />
            </div>
            <div id="lpc-bdg" className="lpc-bdg">
              ✓&nbsp; shift_report.xlsx downloaded
            </div>
          </div>
        </div>
        <svg id="lpc-cur" className="lpc-cur" viewBox="0 0 24 24">
          <path
            d="M3 2l7 18 2.6-7.4L20 10z"
            fill="#0F172A"
            stroke="#fff"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div id="lpc-ana" className="lpc-ana">
        <div className="lpc-ac">
          <div className="lpc-al">SHIFT PASS RATE</div>
          <div className="lpc-ai">
            <svg viewBox="0 0 24 24">
              <path
                d="M3 12h4l2-5 3 10 2-5h7"
                stroke="#FF5E14"
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="lpc-av" id="lpc-av">
            0.0%
          </div>
          <div className="lpc-ad" id="lpc-ad">
            +1.8% vs prev shift
          </div>
          <div className="lpc-ch">
            <b className="on">ALL</b>
            <b>CAM-1</b>
            <b>CAM-2</b>
            <b>20&quot;</b>
            <b>18&quot;</b>
          </div>
          <svg id="lpc-cs" className="lpc-cs" viewBox="0 0 400 110">
            <defs>
              <linearGradient id="lpc-cg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0F172A" stopOpacity=".13" />
                <stop offset="1" stopColor="#0F172A" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path id="lpc-ca" fill="url(#lpc-cg)" />
            <path d="M0,106H400" stroke="#E2E8F0" />
            <path
              id="lpc-cl"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.2"
              strokeLinejoin="round"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset="1"
            />
          </svg>
          <div className="lpc-cap" id="lpc-cap">
            Analytics are generated automatically from every shift.
          </div>
        </div>
      </div>
    </div>
  );
}
