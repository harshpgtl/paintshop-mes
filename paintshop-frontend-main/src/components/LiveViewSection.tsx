"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Play,
  Aperture,
  Scan,
  Search,
  Activity,
  CameraOff,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { DefectEvent, Severity } from "@/types";

interface LiveViewProps {
  logs: DefectEvent[];
  isDetecting: boolean;
  setIsDetecting: (detecting: boolean) => void;
  onSnapshot?: (event: DefectEvent) => void;
  cam1Fps: number;
  cam2Fps: number;
  modelLoaded: boolean;
  activeDetections?: {
    has_part_cam1: boolean;
    has_part_cam2: boolean;
    cam1: any[];
    cam2: any[];
  };
}

export default function LiveViewSection({
  logs,
  isDetecting,
  setIsDetecting,
  onSnapshot,
  cam1Fps,
  cam2Fps,
  modelLoaded,
  activeDetections,
}: LiveViewProps) {
  const [isUndistorted, setIsUndistorted] = useState(true);
  const [isRoiFiltered, setIsRoiFiltered] = useState(true);
  const [searchSap, setSearchSap] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [flashCam, setFlashCam] = useState<string | null>(null);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);
  const snapshotNoticeTimer = useRef<NodeJS.Timeout | null>(null);
  const [streamErrorCam1, setStreamErrorCam1] = useState(false);
  const [streamErrorCam2, setStreamErrorCam2] = useState(false);
  const [streamTimestamp, setStreamTimestamp] = useState<number>(0);
  const [offlineCam1, setOfflineCam1] = useState(true);
  const [offlineCam2, setOfflineCam2] = useState(true);
  const zeroFpsTimer1 = useRef<NodeJS.Timeout | null>(null);
  const zeroFpsTimer2 = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setStreamTimestamp(Date.now());
  }, []);

  // Resilient debounced offline tracking: only transition to offline after 3.5s of continuous zero FPS
  useEffect(() => {
    if (cam1Fps > 0) {
      if (zeroFpsTimer1.current) {
        clearTimeout(zeroFpsTimer1.current);
        zeroFpsTimer1.current = null;
      }
      setOfflineCam1(false);
      setStreamErrorCam1(false);
    } else if (!offlineCam1 ? !zeroFpsTimer1.current : false) {
      zeroFpsTimer1.current = setTimeout(() => {
        setOfflineCam1(true);
        zeroFpsTimer1.current = null;
      }, 3500);
    }
    return () => {
      if (zeroFpsTimer1.current) {
        clearTimeout(zeroFpsTimer1.current);
        zeroFpsTimer1.current = null;
      }
    };
  }, [cam1Fps, offlineCam1]);

  useEffect(() => {
    if (cam2Fps > 0) {
      if (zeroFpsTimer2.current) {
        clearTimeout(zeroFpsTimer2.current);
        zeroFpsTimer2.current = null;
      }
      setOfflineCam2(false);
      setStreamErrorCam2(false);
    } else if (!offlineCam2 ? !zeroFpsTimer2.current : false) {
      zeroFpsTimer2.current = setTimeout(() => {
        setOfflineCam2(true);
        zeroFpsTimer2.current = null;
      }, 3500);
    }
    return () => {
      if (zeroFpsTimer2.current) {
        clearTimeout(zeroFpsTimer2.current);
        zeroFpsTimer2.current = null;
      }
    };
  }, [cam2Fps, offlineCam2]);

  const isCam1Offline = streamErrorCam1 || offlineCam1 || cam1Fps <= 0;
  const isCam2Offline = streamErrorCam2 || offlineCam2 || cam2Fps <= 0;
  const bothCamsOn = !isCam1Offline ? (!isCam2Offline ? (cam1Fps > 0 ? cam2Fps > 0 : false) : false) : false;

  const activePartCam1 = (Boolean(activeDetections?.has_part_cam1) ? (activeDetections?.cam1?.length ?? 0) > 0 : false) ? activeDetections!.cam1[0] : null;
  const activePartCam2 = (Boolean(activeDetections?.has_part_cam2) ? (activeDetections?.cam2?.length ?? 0) > 0 : false) ? activeDetections!.cam2[0] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      triggerCapture("BOTH");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleDetection = async () => {
    try {
      await fetch("/flume-api/controls/ai", { method: "POST" });
      await fetch("/flume-api/controls/production", { method: "POST" });
    } catch (e) {
      console.warn("Flume API controls offline:", e);
    }
    setIsDetecting(!isDetecting);
    setStreamTimestamp(Date.now());
  };

  const handleToggleUndistort = async () => {
    try {
      await fetch("/flume-api/controls/undistort", { method: "POST" });
    } catch (e) {
      console.warn("Flume API controls offline:", e);
    }
    setIsUndistorted(!isUndistorted);
    setStreamTimestamp(Date.now());
  };

  const handleToggleRoi = async () => {
    try {
      await fetch("/flume-api/controls/roi", { method: "POST" });
    } catch (e) {
      console.warn("Flume API controls offline:", e);
    }
    setIsRoiFiltered(!isRoiFiltered);
    setStreamTimestamp(Date.now());
  };

  const triggerCapture = (cam: "CAM 1" | "CAM 2" | "BOTH") => {
    setFlashCam(cam);
    setTimeout(() => setFlashCam(null), 220);

    const camLabel =
      cam === "BOTH"
        ? "Camera 1 & Camera 2"
        : cam === "CAM 1"
        ? "Camera 1 (Front)"
        : "Camera 2 (Back)";
    setSnapshotNotice(`Snapshot taken — ${camLabel}`);
    if (snapshotNoticeTimer.current) {
      clearTimeout(snapshotNoticeTimer.current);
    }
    snapshotNoticeTimer.current = setTimeout(() => {
      setSnapshotNotice(null);
      snapshotNoticeTimer.current = null;
    }, 2500);
  };

  const filteredLogs = logs.filter((log) => {
    const matchesSev = severityFilter === "ALL" || log.severity === severityFilter;
    const q = searchSap.toLowerCase();
    const matchesQuery =
      (log.sapMaterialCode ? log.sapMaterialCode.toLowerCase().includes(q) : false) ||
      (log.partName ? log.partName.toLowerCase().includes(q) : false) ||
      (log.defectType ? log.defectType.toLowerCase().includes(q) : false);
    return matchesSev ? matchesQuery : false;
  });

  const cam1StreamUrl = "/flume-api/stream/cam1?" + new URLSearchParams({
    ai: String(isDetecting),
    undistort: String(isUndistorted),
    _t: String(streamTimestamp),
  }).toString();

  const cam2StreamUrl = "/flume-api/stream/cam2?" + new URLSearchParams({
    ai: String(isDetecting),
    undistort: String(isUndistorted),
    _t: String(streamTimestamp),
  }).toString();

  const getSeverityBadge = (sev: Severity) => {
    switch (sev) {
      case "CRITICAL":
        return {
          bg: "bg-red-50 text-red-700 border-red-300",
          dot: "bg-red-600",
        };
      case "WARNING":
        return {
          bg: "bg-amber-50 text-amber-700 border-amber-300",
          dot: "bg-amber-600",
        };
      case "PASS":
        return {
          bg: "bg-neutral-100 text-neutral-800 border-neutral-300",
          dot: "bg-neutral-700",
        };
      default:
        return {
          bg: "bg-blue-50 text-blue-700 border-blue-300",
          dot: "bg-blue-600",
        };
    }
  };

  return (
    <div className="space-y-3">
      {/* Main Layout: Portrait Dual Camera Viewer on Left, Scrollable Detection Logs on Right */}
      <div className="flex flex-col xl:flex-row gap-3.5 items-start">
        {/* Left Side: Dual Portrait Camera Views with fixed portrait dimensions */}
        <div className="flex flex-col sm:flex-row gap-3.5 shrink-0">
          {/* ================= CAMERA 1 (PORTRAIT VIEW) ================= */}
          <div
            className={`w-full sm:w-[330px] md:w-[340px] bg-white p-2.5 sm:p-3 shadow-xs flex flex-col rounded-[6px] shrink-0 border transition-all duration-150 ${
              flashCam === "CAM 1" || flashCam === "BOTH"
                ? "border-[#ff5e14] ring-4 ring-[#ff5e14]/70 shadow-[0_0_24px_rgba(255,94,20,0.5)]"
                : "border-neutral-300"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 pb-2 mb-2 border-b border-neutral-200">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-tight font-mono whitespace-nowrap">
                  Camera 1 (Front View)
                </h3>
                <span
                  className={`text-[10px] font-mono font-semibold tabular-nums px-1.5 py-0.5 border rounded-[3px] shrink-0 ${
                    isCam1Offline
                      ? "bg-neutral-100 text-neutral-500 border-neutral-300"
                      : "bg-neutral-100 text-neutral-800 border-neutral-300"
                  }`}
                >
                  {isCam1Offline ? "OFFLINE" : `${cam1Fps.toFixed(0)} FPS`}
                </span>
              </div>
              <button
                onClick={() => triggerCapture("CAM 1")}
                disabled={isCam1Offline}
                className={`h-5.5 px-2 text-[10px] font-semibold uppercase tracking-wider transition-colors rounded-[3px] shrink-0 ${
                  isCam1Offline
                    ? "text-neutral-400 bg-neutral-100 border border-neutral-200 cursor-not-allowed"
                    : "text-[#ff5e14] bg-orange-50 hover:bg-orange-100 border border-orange-200 cursor-pointer"
                }`}
              >
                Snapshot ⎵
              </button>
            </div>

            {/* Vertical Portrait Video Viewport (9:16 Aspect) */}
            <div
              className={`relative bg-neutral-950 overflow-hidden aspect-[9/16] w-full flex items-center justify-center transition-transform duration-300 rounded-[4px] ${
                isUndistorted ? "scale-[1.01]" : ""
              }`}
            >
              {flashCam === "CAM 1" ? (
                <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300" />
              ) : null}

              {/* Offline Camera Placeholder */}
              {isCam1Offline ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950 text-neutral-400 select-none z-20">
                  <div className="w-13 h-13 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500 shadow-inner">
                    <CameraOff className="w-6.5 h-6.5 stroke-[1.5]" />
                  </div>
                  <div className="text-center">
                    <span className="text-xs font-semibold text-neutral-300 uppercase tracking-wider block font-mono">
                      Camera Offline
                    </span>
                    <span className="text-[10px] text-neutral-500 block mt-1 font-mono">
                      No Video Feed
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Real Live Stream: Continuous MJPEG from Flume */}
              <img
                src={cam1StreamUrl}
                alt="Camera 1 Live Stream"
                className={`w-full h-full object-cover transition-opacity duration-200 ${
                  isCam1Offline ? "opacity-0 pointer-events-none" : "opacity-100"
                }`}
                onLoad={() => {
                  setStreamErrorCam1(false);
                  setOfflineCam1(false);
                }}
                onError={() => {
                  setStreamErrorCam1(true);
                  setTimeout(() => setStreamTimestamp(Date.now()), 1500);
                }}
              />
            </div>
          </div>

          {/* ================= CAMERA 2 (PORTRAIT VIEW) ================= */}
          <div
            className={`w-full sm:w-[330px] md:w-[340px] bg-white p-2.5 sm:p-3 shadow-xs flex flex-col rounded-[6px] shrink-0 border transition-all duration-150 ${
              flashCam === "CAM 2" || flashCam === "BOTH"
                ? "border-[#ff5e14] ring-4 ring-[#ff5e14]/70 shadow-[0_0_24px_rgba(255,94,20,0.5)]"
                : "border-neutral-300"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 pb-2 mb-2 border-b border-neutral-200">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-tight font-mono whitespace-nowrap">
                  Camera 2 (Back View)
                </h3>
                <span
                  className={`text-[10px] font-mono font-semibold tabular-nums px-1.5 py-0.5 border rounded-[3px] shrink-0 ${
                    isCam2Offline
                      ? "bg-neutral-100 text-neutral-500 border-neutral-300"
                      : "bg-neutral-100 text-neutral-800 border-neutral-300"
                  }`}
                >
                  {isCam2Offline ? "OFFLINE" : `${cam2Fps.toFixed(0)} FPS`}
                </span>
              </div>
              <button
                onClick={() => triggerCapture("CAM 2")}
                disabled={isCam2Offline}
                className={`h-5.5 px-2 text-[10px] font-semibold uppercase tracking-wider transition-colors rounded-[3px] shrink-0 ${
                  isCam2Offline
                    ? "text-neutral-400 bg-neutral-100 border border-neutral-200 cursor-not-allowed"
                    : "text-[#ff5e14] bg-orange-50 hover:bg-orange-100 border border-orange-200 cursor-pointer"
                }`}
              >
                Snapshot ⎵
              </button>
            </div>

            {/* Vertical Portrait Video Viewport (9:16 Aspect) */}
            <div
              className={`relative bg-neutral-950 overflow-hidden aspect-[9/16] w-full flex items-center justify-center transition-transform duration-300 rounded-[4px] ${
                isUndistorted ? "scale-[1.01]" : ""
              }`}
            >
              {flashCam === "CAM 2" ? (
                <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300" />
              ) : null}

              {/* Offline Camera Placeholder */}
              {isCam2Offline ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950 text-neutral-400 select-none z-20">
                  <div className="w-13 h-13 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500 shadow-inner">
                    <CameraOff className="w-6.5 h-6.5 stroke-[1.5]" />
                  </div>
                  <div className="text-center">
                    <span className="text-xs font-semibold text-neutral-300 uppercase tracking-wider block font-mono">
                      Camera Offline
                    </span>
                    <span className="text-[10px] text-neutral-500 block mt-1 font-mono">
                      No Video Feed
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Real Live Stream: Continuous MJPEG from Flume */}
              <img
                src={cam2StreamUrl}
                alt="Camera 2 Live Stream"
                className={`w-full h-full object-cover transition-opacity duration-200 ${
                  isCam2Offline ? "opacity-0 pointer-events-none" : "opacity-100"
                }`}
                onLoad={() => {
                  setStreamErrorCam2(false);
                  setOfflineCam2(false);
                }}
                onError={() => {
                  setStreamErrorCam2(true);
                  setTimeout(() => setStreamTimestamp(Date.now()), 1500);
                }}
              />
            </div>
          </div>
        </div>

        {/* Right Side: Constrained Height, Scrollable Detection Logs */}
        <div className="flex-1 w-full min-w-[300px] bg-white border border-neutral-300 p-3.5 shadow-xs flex flex-col h-[622px] rounded-[6px]">
          {/* Header */}
          <div className="pb-2 border-b border-neutral-200 shrink-0">
            <h3 className="text-xs font-semibold text-neutral-900 uppercase tracking-wider font-sans">
              Detection Logs
            </h3>
          </div>

          {/* Search and Filter Controls */}
          <div className="py-2 space-y-1.5 shrink-0">
            <div className="relative">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchSap}
                onChange={(e) => setSearchSap(e.target.value)}
                placeholder="Filter SAP code..."
                className="w-full h-6.5 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] transition-all font-mono rounded-[4px]"
              />
            </div>

            <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-[4px]">
              {["ALL", "CRITICAL", "WARNING", "PASS"].map((sev) => (
                <button
                  key={sev}
                  onClick={() => setSeverityFilter(sev)}
                  className={`h-5 px-2 text-[9px] font-semibold uppercase tracking-wider transition-all cursor-pointer rounded-[3px] ${
                    severityFilter === sev
                      ? "bg-[#ff5e14] text-white shadow-2xs"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          {/* Internal Scrollable Logs Stream */}
          <div className="flex-1 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
            {!bothCamsOn ? (
              <div className="h-full flex flex-col items-center justify-center py-12 text-center text-neutral-400">
                <Activity className="w-6 h-6 mb-2 text-neutral-300 animate-pulse" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                  Awaiting Camera Feeds
                </span>
                <p className="text-[11px] text-neutral-500 mt-1 max-w-[200px]">
                  Live detection logs will begin streaming once both cameras are online.
                </p>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center py-12 text-center text-neutral-400">
                <Activity className="w-6 h-6 mb-2 text-neutral-300 animate-pulse" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                  No Parts Detected
                </span>
                <p className="text-[11px] text-neutral-500 mt-1 max-w-[200px]">
                  {isDetecting
                    ? "Both cameras active. Detecting parts on the conveyor line in real time."
                    : "Detection paused. Click 'Start Detection' to begin inference."}
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {filteredLogs.map((log, idx) => {
                  const rawCam = log.camera ? String(log.camera).toUpperCase() : "";
                  const camLabel = rawCam.includes("2") || rawCam.includes("BACK") ? "BACK" : "FRONT";
                  const isTopItem = idx === 0;
                  const confLabel =
                    typeof log.confidence === "number"
                      ? `${(log.confidence * 100).toFixed(1)}%`
                      : log.confidence;

                  return (
                    <motion.div
                      key={log.id}
                      initial={{ opacity: 0, y: -14, maxHeight: 0 }}
                      animate={{ opacity: 1, y: 0, maxHeight: 160 }}
                      exit={{ opacity: 0, maxHeight: 0 }}
                      transition={{
                        maxHeight: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                        opacity: { duration: 0.22, ease: "easeOut" },
                        y: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                      }}
                      className="overflow-hidden pb-2"
                    >
                      <div
                        className={`px-3 py-2.5 border transition-colors duration-200 rounded-[5px] select-text ${
                          isTopItem
                            ? "bg-white border-[#ff5e14]/60 shadow-xs ring-1 ring-[#ff5e14]/20"
                            : "bg-neutral-50 border-neutral-200 hover:border-neutral-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-neutral-950 font-mono tracking-tight truncate">
                              {log.partName}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-mono font-semibold uppercase rounded-[3px] border shrink-0 ${
                                camLabel === "FRONT"
                                  ? "bg-neutral-100 text-neutral-700 border-neutral-200"
                                  : "bg-orange-50 text-[#ff5e14] border-orange-200"
                              }`}
                            >
                              {camLabel}
                            </span>
                          </div>
                          <span className="font-mono text-neutral-500 text-[10px] tabular-nums shrink-0">
                            {log.timestamp}
                          </span>
                        </div>

                        <div className="mt-1.5 pt-1.5 border-t border-neutral-200/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span className="font-semibold text-neutral-900">
                              {log.sapMaterialCode}
                            </span>
                            <span className="text-neutral-300">·</span>
                            <span className="text-neutral-600 truncate">
                              {log.color || "PURE_WHITE"}
                            </span>
                          </div>
                          <span className="font-bold text-neutral-950 tabular-nums shrink-0">
                            {confLabel}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>

      {snapshotNotice ? (
        <div className="px-2.5 py-1 bg-neutral-900 text-white text-[11px] font-mono rounded-[4px] flex items-center gap-1.5 shadow-xs self-end">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff5e14]" />
          <span>{snapshotNotice}</span>
        </div>
      ) : null}
    </div>
  );
}
