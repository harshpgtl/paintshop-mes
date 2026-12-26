"use client";

import React, { useState, useEffect, useRef } from "react";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import LiveViewSection from "@/components/LiveViewSection";
import AnalyticsSection from "@/components/AnalyticsSection";
import FlagIssueSection from "@/components/FlagIssueSection";
import ReportsSection from "@/components/ReportsSection";
import SapMappingSection from "@/components/SapMappingSection";
import SettingsSection from "@/components/SettingsSection";
import LoginPage, {
  AUTH_STORAGE_KEY,
  AuthSessionUser,
  PersistedAuthState,
} from "@/components/LoginPage";
import {
  AccessRequest,
  ManagedUser,
  UserRole,
  canWriteSap,
  findAuthorizedUser,
  loadAccessRequests,
  loadManagedUsers,
  resolveUserRole,
  saveAccessRequests,
  saveManagedUsers,
} from "@/lib/accessControl";
import {
  ALL_PART_CLASSES,
  initialTelemetry,
} from "@/data/mockData";
import { DefectEvent, SystemAlert } from "@/types";

const RUNTIME_STORAGE_KEY = "paintshop_mes_runtime_v2";
const FULLSCREEN_EXITED_KEY = "paintshop_mes_fullscreen_exited_v1";

interface LoggedSpatialSpot {
  key: string; // e.g. "FRONT:base_20"
  bbox: number[] | null;
  cx: number;
  cy: number;
  lastSeenAt: number;
}

interface PersistedRuntimeState {
  bootId: string;
  currentTab: string;
  defectLogs: DefectEvent[];
  totalInspected: number;
  cumulativeClassCounts: Record<string, number>;
  cumulativeDefectCounts: {
    scratch: number;
    dent: number;
    runSag: number;
    orangePeel: number;
  };
  alerts: SystemAlert[];
  liveSeq: number;
  loggedSpots: LoggedSpatialSpot[];
}

function resolvePartClass(rawName: string): string {
  const p = (rawName || "").toLowerCase().trim();
  const exact = ALL_PART_CLASSES.find((c) => c === p);
  if (exact) return exact;
  const sub = ALL_PART_CLASSES.find((c) => p.includes(c) || c.includes(p));
  if (sub) return sub;
  const prefix = ALL_PART_CLASSES.find((c) => p.startsWith(c.split("_")[0]));
  return prefix || "cabinet";
}

function buildEmptyClassCounts(): Record<string, number> {
  return Object.fromEntries(ALL_PART_CLASSES.map((c) => [c, 0]));
}

function getBboxCenter(det: any): { bbox: number[] | null; cx: number; cy: number; hasBbox: boolean } {
  const b = det?.bbox;
  if (Array.isArray(b) && b.length >= 4) {
    const box = [Number(b[0]), Number(b[1]), Number(b[2]), Number(b[3])];
    return {
      bbox: box,
      cx: (box[0] + box[2]) / 2,
      cy: (box[1] + box[3]) / 2,
      hasBbox: true,
    };
  }
  return { bbox: null, cx: 0, cy: 0, hasBbox: false };
}

function computeBboxIoU(a: number[] | null, b: number[] | null): number {
  if (!a || !b || a.length < 4 || b.length < 4) return 0;
  const xA = Math.max(a[0], b[0]);
  const yA = Math.max(a[1], b[1]);
  const xB = Math.min(a[2], b[2]);
  const yB = Math.min(a[3], b[3]);
  const interArea = Math.max(0, xB - xA) * Math.max(0, yB - yA);
  if (interArea <= 0) return 0;
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

export default function Home() {
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>(() =>
    loadManagedUsers()
  );
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>(() =>
    loadAccessRequests()
  );
  const [currentTab, setCurrentTab] = useState<string>("live");
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isDetecting, setIsDetecting] = useState<boolean>(true);
  const [defectLogs, setDefectLogs] = useState<DefectEvent[]>([]);
  const [totalInspected, setTotalInspected] = useState<number>(0);
  const [revisedCount, setRevisedCount] = useState<number>(0);
  const [cumulativeClassCounts, setCumulativeClassCounts] = useState<Record<string, number>>(
    buildEmptyClassCounts
  );
  const [cumulativeDefectCounts, setCumulativeDefectCounts] = useState({
    scratch: 0,
    dent: 0,
    runSag: 0,
    orangePeel: 0,
  });
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [cam1Fps, setCam1Fps] = useState<number>(0);
  const [cam2Fps, setCam2Fps] = useState<number>(0);
  const [modelLoaded, setModelLoaded] = useState<boolean>(true);
  const [activeDetections, setActiveDetections] = useState<{
    has_part_cam1: boolean;
    has_part_cam2: boolean;
    cam1: any[];
    cam2: any[];
  }>({
    has_part_cam1: false,
    has_part_cam2: false,
    cam1: [],
    cam2: [],
  });

  // Server boot identity + spatial deduplication & gradual 1-by-1 stacking state
  const serverBootIdRef = useRef<string | null>(null);
  const liveSeqRef = useRef<number>(0);
  const loggedSpotsRef = useRef<LoggedSpatialSpot[]>([]);
  const dripQueueRef = useRef<DefectEvent[]>([]);
  const dashboardScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const hydrateFromDb = async () => {
      try {
        const [analyticsRes, detectionsRes] = await Promise.all([
          fetch("/api/analytics?range=today", { cache: "no-store" }),
          fetch("/api/detections?page=1&limit=50", { cache: "no-store" }),
        ]);
        if (cancelled) return;

        if (analyticsRes.ok) {
          const a = await analyticsRes.json();
          if (typeof a.totalParts === "number" && a.totalParts > 0) {
            setTotalInspected(a.totalParts);
          }
          if (typeof a.revisedParts === "number") {
            setRevisedCount(a.revisedParts);
          }
          if (Array.isArray(a.byPartType) && a.byPartType.length > 0) {
            setCumulativeClassCounts((prev) => {
              const next = { ...prev };
              for (const row of a.byPartType) {
                if (row.part_type) next[row.part_type] = Number(row.count || 0);
              }
              return next;
            });
          }
        }

        if (detectionsRes.ok) {
          const d = await detectionsRes.json();
          if (Array.isArray(d.items) && d.items.length > 0) {
            const mapped = d.items.map((r: any) => ({
              id: `db-${r.id}`,
              timestamp: r.detected_at
                ? new Date(r.detected_at).toLocaleTimeString("en-GB", {
                    timeZone: "Asia/Kolkata",
                    hour12: false,
                  })
                : "",
              partName: r.part_type,
              sizeClass: r.size_spec || "",
              camera: r.fused_from === "CAM2" ? "BACK" : r.fused_from === "CAM1" ? "FRONT" : "FUSED",
              sapMaterialCode: r.sap_code || "UNMAPPED",
              color: r.color || "PALE WHITE",
              confidence: Number(r.confidence || 0) > 1 ? Number(r.confidence) / 100 : Number(r.confidence || 0),
              defectType: r.revised ? "REVISED" : "VERIFIED",
              severity: "PASS",
              status: r.revised ? "Reviewed" : "VERIFIED",
              thumbnail: "",
              notes: r.revised_from ? `Revised from ${r.revised_from}` : "",
            }));
            setDefectLogs(mapped);
          }
        }
      } catch {
        // Ignore transient fetch errors on initial load
      }
    };
    hydrateFromDb();
    const timer = setInterval(() => {
      fetch("/api/analytics?range=today", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((a) => {
          if (cancelled || !a) return;
          if (typeof a.totalParts === "number") setTotalInspected(a.totalParts);
          if (typeof a.revisedParts === "number") setRevisedCount(a.revisedParts);
          if (Array.isArray(a.byPartType)) {
            setCumulativeClassCounts(() => {
              const next = buildEmptyClassCounts();
              for (const row of a.byPartType) {
                if (row.part_type) next[row.part_type] = Number(row.count || 0);
              }
              return next;
            });
          }
        })
        .catch(() => {});
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Restore current session on browser refresh, or reset to mock baseline if PaintShopMES restarted
  useEffect(() => {
    let cancelled = false;

    const initSession = async () => {
      try {
        const res = await fetch("/api/session-boot", { cache: "no-store" });
        const data = res.ok ? await res.json() : null;
        const serverBootId: string | null = data?.bootId || null;
        if (cancelled) return;

        serverBootIdRef.current = serverBootId;

        if (serverBootId && typeof window !== "undefined") {
          const currentDirectory = loadManagedUsers();
          setManagedUsers(currentDirectory);
          setAccessRequests(loadAccessRequests());
          const rawAuth = localStorage.getItem(AUTH_STORAGE_KEY);
          if (rawAuth) {
            try {
              const savedAuth: PersistedAuthState = JSON.parse(rawAuth);
              if (
                savedAuth &&
                savedAuth.bootId === serverBootId &&
                savedAuth.user?.identifier &&
                findAuthorizedUser(savedAuth.user.identifier, currentDirectory)
              ) {
                setAuthUser(savedAuth.user);
              } else {
                localStorage.removeItem(AUTH_STORAGE_KEY);
              }
            } catch {
              localStorage.removeItem(AUTH_STORAGE_KEY);
            }
          }

          const rawSaved = localStorage.getItem(RUNTIME_STORAGE_KEY);
          if (rawSaved) {
            try {
              const saved: PersistedRuntimeState = JSON.parse(rawSaved);
              if (saved && saved.bootId === serverBootId) {
                if (saved.currentTab) setCurrentTab(saved.currentTab);
                if (Array.isArray(saved.alerts)) setAlerts(saved.alerts);
                if (typeof saved.liveSeq === "number") liveSeqRef.current = saved.liveSeq;
                if (Array.isArray(saved.loggedSpots)) {
                  const now = Date.now();
                  loggedSpotsRef.current = saved.loggedSpots.map((s) => ({
                    ...s,
                    lastSeenAt: now,
                  }));
                }
              } else {
                localStorage.removeItem(RUNTIME_STORAGE_KEY);
              }
            } catch {
              localStorage.removeItem(RUNTIME_STORAGE_KEY);
            }
          }
        }
      } catch {
        // Fallback silently to mock baseline if session-boot check fails
      } finally {
        if (!cancelled) {
          setIsHydrated(true);
        }
      }
    };

    initSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-fullscreen whenever the page is opened, unless the user explicitly exited fullscreen
  useEffect(() => {
    if (!isHydrated || typeof window === "undefined") return;

    try {
      if (sessionStorage.getItem(FULLSCREEN_EXITED_KEY) === "1") {
        return;
      }
    } catch {
      return;
    }

    let wasFullscreen = Boolean(document.fullscreenElement);

    const removeGestureListeners = () => {
      window.removeEventListener("click", onFirstInteraction, true);
      window.removeEventListener("keydown", onFirstInteraction, true);
    };

    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        wasFullscreen = true;
        removeGestureListeners();
      } else if (wasFullscreen) {
        // User explicitly exited fullscreen (Esc / browser exit button): do not force back
        wasFullscreen = false;
        try {
          sessionStorage.setItem(FULLSCREEN_EXITED_KEY, "1");
        } catch {
          // Ignore storage errors
        }
        removeGestureListeners();
      }
    };

    const tryEnterFullscreen = async () => {
      try {
        if (sessionStorage.getItem(FULLSCREEN_EXITED_KEY) === "1") return;
      } catch {
        return;
      }
      if (document.fullscreenElement) {
        wasFullscreen = true;
        removeGestureListeners();
        return;
      }
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          wasFullscreen = true;
          removeGestureListeners();
        }
      } catch {
        // Browsers require user activation if not launched with --start-fullscreen
      }
    };

    const onFirstInteraction = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") {
          try {
            sessionStorage.setItem(FULLSCREEN_EXITED_KEY, "1");
          } catch {
            // Ignore
          }
          removeGestureListeners();
          return;
        }
        if (e.key === "F11") {
          removeGestureListeners();
          return;
        }
      }
      removeGestureListeners();
      tryEnterFullscreen();
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    tryEnterFullscreen();
    if (!document.fullscreenElement) {
      window.addEventListener("click", onFirstInteraction, true);
      window.addEventListener("keydown", onFirstInteraction, true);
    }

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      removeGestureListeners();
    };
  }, [isHydrated]);

  // Persist current session state on any update once hydrated
  useEffect(() => {
    if (!isHydrated || !serverBootIdRef.current) return;
    try {
      const payload: PersistedRuntimeState = {
        bootId: serverBootIdRef.current,
        currentTab,
        defectLogs,
        totalInspected,
        cumulativeClassCounts,
        cumulativeDefectCounts,
        alerts,
        liveSeq: liveSeqRef.current,
        loggedSpots: loggedSpotsRef.current,
      };
      localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    isHydrated,
    currentTab,
    defectLogs,
    totalInspected,
    cumulativeClassCounts,
    cumulativeDefectCounts,
    alerts,
  ]);

  // Push a single live item onto the live view stack (analytics totals come strictly from Postgres /api/analytics)
  const commitSingleDetection = (item: DefectEvent) => {
    setDefectLogs((prev) => [item, ...prev].slice(0, 100));
    const d = (item.defectType || "").toUpperCase();
    if (
      d.includes("SCRATCH") ||
      d.includes("DENT") ||
      d.includes("RUN") ||
      d.includes("SAG") ||
      d.includes("ORANGE") ||
      d.includes("PEEL")
    ) {
      setCumulativeDefectCounts((prev) => ({
        scratch: prev.scratch + (d.includes("SCRATCH") ? 1 : 0),
        dent: prev.dent + (d.includes("DENT") ? 1 : 0),
        runSag: prev.runSag + (d.includes("RUN") || d.includes("SAG") ? 1 : 0),
        orangePeel: prev.orangePeel + (d.includes("ORANGE") || d.includes("PEEL") ? 1 : 0),
      }));
    }
  };

  // Gradual 1-by-1 stack drip timer (pops 1 queued card every 380ms)
  useEffect(() => {
    if (!isHydrated || !authUser) return;
    const dripTimer = setInterval(() => {
      if (dripQueueRef.current.length > 0) {
        const nextItem = dripQueueRef.current.shift();
        if (nextItem) {
          commitSingleDetection(nextItem);
        }
      }
    }, 380);
    return () => clearInterval(dripTimer);
  }, [isHydrated, authUser]);

  // Responsive sidebar: auto-collapse on smaller screens (< 1024px)
  useEffect(() => {
    const checkScreenSize = () => {
      if (typeof window !== "undefined") {
        setIsCollapsed(window.innerWidth < 1024);
      }
    };
    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  // Real-time synchronization with Flume Station backend on http://127.0.0.1:8000
  // Polls every 450ms (matching Flume persistence_sec=0.45) with spatial bbox deduplication
  useEffect(() => {
    if (!isHydrated || !authUser) return;
    let isMounted = true;
    let isSyncing = false;

    const syncFlumeStation = async () => {
      if (isSyncing) return;
      isSyncing = true;

      try {
        let isCam1Up = false;
        let isCam2Up = false;

        const [healthRes, activeRes] = await Promise.all([
          fetch("/flume-api/health", {
            cache: "no-store",
            signal: AbortSignal.timeout(2000),
          }),
          fetch("/flume-api/mes/active", {
            cache: "no-store",
            signal: AbortSignal.timeout(2000),
          }),
        ]);

        if (healthRes.ok) {
          const health = await healthRes.json();
          if (isMounted) {
            const c1Fps = typeof health.cam1?.fps === "number" ? health.cam1.fps : 0;
            const c2Fps = typeof health.cam2?.fps === "number" ? health.cam2.fps : 0;
            setCam1Fps(c1Fps);
            setCam2Fps(c2Fps);
            if (health.model_loaded !== undefined) setModelLoaded(health.model_loaded);
            isCam1Up = c1Fps > 0;
            isCam2Up = c2Fps > 0;
          }
        } else if (isMounted) {
          setCam1Fps(0);
          setCam2Fps(0);
        }

        if (activeRes.ok) {
          const activeData = await activeRes.json();
          if (isMounted) {
            setActiveDetections(activeData);
          }

          const now = Date.now();
          // Expire spots only after 4.5s continuous absence so flickering detections don't re-stack
          loggedSpotsRef.current = loggedSpotsRef.current.filter(
            (spot) => now - spot.lastSeenAt < 4500
          );

          if (isCam1Up && isCam2Up && isDetecting) {
            const candidates: Array<{ camLabel: "FRONT" | "BACK"; det: any }> = [];
            if (Array.isArray(activeData?.cam1)) {
              for (const det of activeData.cam1) {
                candidates.push({ camLabel: "FRONT", det });
              }
            }
            if (Array.isArray(activeData?.cam2)) {
              for (const det of activeData.cam2) {
                candidates.push({ camLabel: "BACK", det });
              }
            }

            const newDetections: DefectEvent[] = [];
            const matchedSpotIndices = new Set<number>();
            const timeStr = new Date().toLocaleTimeString([], {
              hour12: false,
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });

            for (const { camLabel, det } of candidates) {
              const partName = String(det.partName || det.class_name || "").trim();
              if (!partName) continue;

              const key = `${camLabel}:${partName.toLowerCase()}`;
              const { bbox, cx, cy, hasBbox } = getBboxCenter(det);

              // 1-to-1 greedy match against existing tracked spots (IoU >= 0.20 or close center < 140px)
              let bestSpotIdx = -1;
              let bestScore = -1;

              loggedSpotsRef.current.forEach((s, idx) => {
                if (matchedSpotIndices.has(idx) || s.key !== key) return;
                if (!hasBbox) {
                  bestSpotIdx = idx;
                  bestScore = 1;
                  return;
                }
                const iou = computeBboxIoU(bbox, s.bbox);
                const dist = Math.hypot(cx - s.cx, cy - s.cy);
                if (iou >= 0.2 || dist < 140) {
                  const score = iou >= 0.2 ? 1 + iou : 1 - dist / 140;
                  if (score > bestScore) {
                    bestScore = score;
                    bestSpotIdx = idx;
                  }
                }
              });

              if (bestSpotIdx !== -1) {
                matchedSpotIndices.add(bestSpotIdx);
                const existingSpot = loggedSpotsRef.current[bestSpotIdx];
                existingSpot.lastSeenAt = now;
                if (hasBbox) {
                  existingSpot.bbox = bbox;
                  existingSpot.cx = cx;
                  existingSpot.cy = cy;
                }
                continue;
              }

              // Genuine new part detection at an untracked location or after >4.5s absence
              const newSpotIdx = loggedSpotsRef.current.length;
              loggedSpotsRef.current.push({
                key,
                bbox,
                cx,
                cy,
                lastSeenAt: now,
              });
              matchedSpotIndices.add(newSpotIdx);

              const rawConf = det.confidence;
              let parsedConf = 0.95;
              if (typeof rawConf === "number") {
                parsedConf = rawConf > 1.0 ? rawConf / 100 : rawConf;
              } else if (typeof rawConf === "string") {
                parsedConf = parseFloat(rawConf.replace("%", "")) / 100;
              }

              const seqNum = liveSeqRef.current++;
              const uniqueId = `#FL-${String(seqNum).padStart(5, "0")}`;

              newDetections.push({
                id: uniqueId,
                timestamp: timeStr,
                camera: camLabel,
                partName,
                sapMaterialCode: det.sapMaterialCode || det.sap_code || "SAP-41008440",
                sapBatchNumber: "BATCH-20-LIVE",
                defectType: "VERIFIED",
                severity: "PASS",
                confidence: parsedConf,
                filmThicknessMicrons: 0,
                color: det.color || "PURE_WHITE",
                sizeClass: det.sizeClass || det.size_class || '20"',
                bbox: det.bbox || undefined,
                obb_corners: det.obb_corners || undefined,
                status: "VERIFIED",
              });
            }

            if (newDetections.length > 0) {
              dripQueueRef.current = [...dripQueueRef.current, ...newDetections].slice(-20);
            }
          }
        }
      } catch {
        if (isMounted) {
          setCam1Fps(0);
          setCam2Fps(0);
        }
      } finally {
        isSyncing = false;
      }
    };

    syncFlumeStation();
    const interval = setInterval(syncFlumeStation, 450);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isHydrated, authUser, isDetecting]);

  const handleLogin = (user: AuthSessionUser) => {
    setAuthUser(user);
    if (typeof window !== "undefined" && serverBootIdRef.current) {
      try {
        const payload: PersistedAuthState = {
          bootId: serverBootIdRef.current,
          user,
        };
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleSignOut = () => {
    setAuthUser(null);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  };

  // Handlers
  const handleMarkReviewed = (id: string) => {
    setDefectLogs((prev) =>
      prev.map((log) => (log.id === id ? { ...log, status: "Reviewed" } : log))
    );
  };

  const handleFlagRework = (id: string) => {
    setDefectLogs((prev) =>
      prev.map((log) => (log.id === id ? { ...log, status: "Flagged" } : log))
    );
  };

  const handleSnapshot = () => {
    // Snapshot triggers a UI notification only; does not alter detection/defect logs or analytics
  };

  const handleAcknowledgeAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a))
    );
  };

  useEffect(() => {
    const container = dashboardScrollRef.current;
    if (!isHydrated || !authUser || !container) return;

    let targetTop = container.scrollTop;
    let currentTop = container.scrollTop;
    let frameId = 0;
    let lastTime = 0;

    const canChildScroll = (target: EventTarget | null, deltaY: number): boolean => {
      let node = target instanceof HTMLElement ? target : null;
      while (node && node !== container) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (
          (overflowY === "auto" || overflowY === "scroll") &&
          node.scrollHeight > node.clientHeight + 1
        ) {
          if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) {
            return true;
          }
          if (deltaY < 0 && node.scrollTop > 1) {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const tick = (now: number): void => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
      lastTime = now;

      const diff = targetTop - currentTop;
      if (Math.abs(diff) < 0.4) {
        currentTop = targetTop;
        container.scrollTop = targetTop;
        frameId = 0;
        lastTime = 0;
        return;
      }

      const factor = 1 - Math.exp(-11 * dt);
      currentTop += diff * factor;
      container.scrollTop = currentTop;
      frameId = window.requestAnimationFrame(tick);
    };

    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || e.metaKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (canChildScroll(e.target, e.deltaY)) return;

      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      if (maxScroll <= 0) return;

      e.preventDefault();

      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 24;
      else if (e.deltaMode === 2) delta *= container.clientHeight;

      if (!frameId) {
        currentTop = container.scrollTop;
        targetTop = container.scrollTop;
      }

      targetTop = Math.min(maxScroll, Math.max(0, targetTop + delta * 0.92));

      if (!frameId) {
        lastTime = 0;
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const onNativeScroll = (): void => {
      if (!frameId) {
        currentTop = container.scrollTop;
        targetTop = container.scrollTop;
      }
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("scroll", onNativeScroll, { passive: true });

    return () => {
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("scroll", onNativeScroll);
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [isHydrated, authUser]);

  useEffect(() => {
    const container = dashboardScrollRef.current;
    if (container) {
      container.scrollTop = 0;
    }
  }, [currentTab]);

  const pendingDefectsCount = defectLogs.filter(
    (l) => l.status === "Pending" || l.status === "Flagged"
  ).length;

  const unackAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  const activeUserRole: UserRole = authUser
    ? resolveUserRole(authUser.identifier, managedUsers)
    : "read";

  const handleUpdateUsers = (nextUsers: ManagedUser[]): void => {
    const persisted = saveManagedUsers(nextUsers);
    setManagedUsers(persisted);
  };

  const handleUpdateRequests = (nextRequests: AccessRequest[]): void => {
    const persisted = saveAccessRequests(nextRequests);
    setAccessRequests(persisted);
  };

  useEffect(() => {
    if (currentTab === "settings") {
      setManagedUsers(loadManagedUsers());
      setAccessRequests(loadAccessRequests());
    }
  }, [currentTab]);

  if (!isHydrated) {
    return <main className="h-screen w-screen bg-white" />;
  }

  if (!authUser) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <main className="h-screen w-screen flex flex-row overflow-hidden bg-white select-none">
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        defectCount={pendingDefectsCount}
        alertCount={unackAlertsCount}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col bg-[#fcfcfd] overflow-hidden">
        <Header
          currentTab={currentTab}
          onActionClick={() => {}}
          signedInUser={authUser.identifier}
          userRole={activeUserRole}
          onSignOut={handleSignOut}
        />

        {(cam1Fps <= 0 || cam2Fps <= 0) && (
          <div className="mx-3 sm:mx-5 md:mx-6 mt-3 px-4 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs sm:text-sm font-medium flex items-center justify-between">
            <span>
              Camera Offline ({cam1Fps <= 0 && cam2Fps <= 0 ? "CAM1 & CAM2" : cam1Fps <= 0 ? "CAM1" : "CAM2"}) — Counting Paused Until Both Cameras Reconnect
            </span>
          </div>
        )}

        <div
          ref={dashboardScrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 md:px-6 py-3 sm:py-4 [scrollbar-gutter:stable]"
        >
          <>
              <div
                key="tab-live"
                className={currentTab === "live" ? "w-full" : "hidden"}
              >
                <LiveViewSection
                  logs={defectLogs}
                  isDetecting={isDetecting}
                  setIsDetecting={setIsDetecting}
                  onSnapshot={handleSnapshot}
                  cam1Fps={cam1Fps}
                  cam2Fps={cam2Fps}
                  modelLoaded={modelLoaded}
                  activeDetections={activeDetections}
                />
              </div>

              {currentTab === "analytics" ? (
                <div key="tab-analytics" className="w-full">
                  <AnalyticsSection
                    telemetry={initialTelemetry}
                    logs={defectLogs}
                    totalInspected={totalInspected}
                    revisedCount={revisedCount}
                    cumulativeClassCounts={cumulativeClassCounts}
                    cumulativeDefectCounts={cumulativeDefectCounts}
                  />
                </div>
              ) : null}

              {currentTab === "defects" ? (
                <div key="tab-defects" className="w-full">
                  <FlagIssueSection
                    defects={defectLogs}
                    onMarkReviewed={handleMarkReviewed}
                    onFlagRework={handleFlagRework}
                    currentUser={authUser.identifier}
                  />
                </div>
              ) : null}

              {currentTab === "alerts" ? (
                <div key="tab-alerts" className="w-full">
                  <ReportsSection
                    alerts={alerts}
                    onAcknowledge={handleAcknowledgeAlert}
                    logs={defectLogs}
                    currentUser={authUser.identifier}
                  />
                </div>
              ) : null}

              {currentTab === "sap" ? (
                <div key="tab-sap" className="w-full">
                  <SapMappingSection canEdit={canWriteSap(activeUserRole)} />
                </div>
              ) : null}

              {currentTab === "settings" ? (
                <div key="tab-settings" className="w-full">
                  <SettingsSection
                    currentUserIdentifier={authUser.identifier}
                    currentUserRole={activeUserRole}
                    users={managedUsers}
                    onUpdateUsers={handleUpdateUsers}
                    accessRequests={accessRequests}
                    onUpdateRequests={handleUpdateRequests}
                  />
                </div>
              ) : null}
          </>
        </div>
      </div>
    </main>
  );
}
