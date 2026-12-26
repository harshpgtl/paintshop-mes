"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  Flag,
  RotateCcw,
  Pause,
  Play,
} from "lucide-react";
import { DefectEvent } from "@/types";
import { ALL_PART_CLASSES } from "@/data/mockData";

interface DefectLogsProps {
  defects: DefectEvent[];
  onMarkReviewed: (id: string) => void;
  onFlagRework: (id: string) => void;
  currentUser?: string;
}

type IssueKind = "class_mismatch" | "invalid";

interface FlaggedIssue {
  kind: IssueKind;
  actualClass?: string;
  note?: string;
  flaggedAt: string;
  flaggedBy?: string;
}

const FLAGGED_STORAGE_KEY = "paintshop_mes_flagged_issues_v1";

/**
 * Flag Issue view with feed-freeze support, inline row flagging, and date/time/camera filters.
 */
export default function DefectLogsSection({
  defects,
  currentUser = "Operator",
}: DefectLogsProps): React.ReactElement {
  const [search, setSearch] = useState<string>("");
  const [cameraFilter, setCameraFilter] = useState<"ALL" | "FRONT" | "BACK">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNFLAGGED" | "FLAGGED">("ALL");
  const [timeFrom, setTimeFrom] = useState<string>("");
  const [timeTo, setTimeTo] = useState<string>("");
  const [flags, setFlags] = useState<Record<string, FlaggedIssue>>({});

  const [isFrozen, setIsFrozen] = useState<boolean>(false);
  const [frozenSnapshot, setFrozenSnapshot] = useState<DefectEvent[]>([]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [modalKind, setModalKind] = useState<IssueKind>("class_mismatch");
  const [actualClass, setActualClass] = useState<string>("");
  const [issueNote, setIssueNote] = useState<string>("");

  const [dbPage, setDbPage] = useState<number>(1);
  const [dbTotal, setDbTotal] = useState<number>(0);
  const [pagedRows, setPagedRows] = useState<DefectEvent[] | null>(null);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);

  const loadDbPage = async (targetPage: number): Promise<void> => {
    if (targetPage <= 1) {
      setDbPage(1);
      setPagedRows(null);
      return;
    }
    setLoadingPage(true);
    try {
      const res = await fetch(`/api/detections?page=${targetPage}&limit=50`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setDbTotal(Number(d.total || 0));
        setDbPage(targetPage);
        const mapped: DefectEvent[] = (d.items || []).map((r: any) => ({
          id: `db-${r.id}`,
          timestamp: r.detected_at
            ? new Date(r.detected_at).toLocaleTimeString("en-GB", {
                timeZone: "Asia/Kolkata",
                hour12: false,
              })
            : "",
          partName: r.part_type,
          camera: r.fused_from === "CAM2" ? "BACK" : r.fused_from === "CAM1" ? "FRONT" : "FUSED",
          sapMaterialCode: r.sap_code || "UNMAPPED",
          color: r.color || "PALE WHITE",
          confidence: Number(r.confidence || 0) > 1 ? Number(r.confidence) / 100 : Number(r.confidence || 0),
          defectType: r.revised ? "REVISED" : "VERIFIED",
          severity: "PASS",
          status: r.revised ? "Reviewed" : "VERIFIED",
          thumbnail: "",
        }));
        setPagedRows(mapped);
      }
    } finally {
      setLoadingPage(false);
    }
  };

  useEffect(() => {
    fetch("/api/detections?page=1&limit=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.total === "number") setDbTotal(d.total);
      })
      .catch(() => {});
  }, [defects.length]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FLAGGED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") setFlags(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const persistFlags = (next: Record<string, FlaggedIssue>): void => {
    setFlags(next);
    try {
      localStorage.setItem(FLAGGED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const toggleFreeze = (): void => {
    if (isFrozen) {
      setIsFrozen(false);
    } else {
      setFrozenSnapshot(defects);
      setIsFrozen(true);
    }
  };

  const openFlagPrompt = (item: DefectEvent, kind: IssueKind): void => {
    if (!isFrozen) {
      setFrozenSnapshot(defects);
      setIsFrozen(true);
    }
    setActiveId(item.id);
    setModalKind(kind);
    setActualClass("");
    setIssueNote("");
  };

  const handleSaveFlag = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!activeId) return;
    if (modalKind === "class_mismatch" && !actualClass) return;
    const numericId = activeId.startsWith("db-") ? Number(activeId.slice(3)) : NaN;
    if (Number.isFinite(numericId) && numericId > 0) {
      fetch("/api/flags", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          eventId: numericId,
          issueType: modalKind,
          note:
            modalKind === "class_mismatch"
              ? `Actual: ${actualClass}${issueNote.trim() ? ` | ${issueNote.trim()}` : ""}`
              : issueNote.trim() || null,
        }),
      }).catch(() => {});
    }
    const next: Record<string, FlaggedIssue> = {
      ...flags,
      [activeId]: {
        kind: modalKind,
        actualClass: modalKind === "class_mismatch" ? actualClass : undefined,
        note: issueNote.trim() || undefined,
        flaggedAt: new Date().toLocaleTimeString("en-GB", { hour12: false }),
        flaggedBy: currentUser || "Operator",
      },
    };
    persistFlags(next);
    setActiveId(null);
  };

  const handleClearFlag = (id: string): void => {
    const next = { ...flags };
    delete next[id];
    persistFlags(next);
  };

  const sourceList = isFrozen ? frozenSnapshot : pagedRows !== null ? pagedRows : defects;

  const filtered = sourceList.filter((d) => {
    const rawCam = d.camera ? String(d.camera).toUpperCase() : "";
    const camLabel = rawCam.includes("2") || rawCam.includes("BACK") ? "BACK" : "FRONT";
    if (cameraFilter !== "ALL" && camLabel !== cameraFilter) return false;

    const isFlagged = Boolean(flags[d.id]);
    if (statusFilter === "FLAGGED" && !isFlagged) return false;
    if (statusFilter === "UNFLAGGED" && isFlagged) return false;

    const ts = (d.timestamp || "").slice(0, 5);
    if (timeFrom && ts && ts < timeFrom) return false;
    if (timeTo && ts && ts > timeTo) return false;

    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      d.partName.toLowerCase().includes(q) ||
      d.sapMaterialCode.toLowerCase().includes(q) ||
      (d.color || "").toLowerCase().includes(q) ||
      camLabel.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-neutral-200/90 p-4 shadow-xs space-y-3 rounded-[6px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Flag className="w-4 h-4 text-neutral-700 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-tight font-sans">
                Flag Issue
              </h2>
              <p className="text-[11px] text-neutral-500 font-normal">
                Filter detection logs and flag class mismatches or invalid counts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFreeze}
              className={`h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold border rounded-[4px] cursor-pointer ${
                isFrozen
                  ? "bg-[#ff5e14] text-white border-[#ff5e14]"
                  : "bg-white hover:bg-neutral-50 text-neutral-800 border-neutral-300"
              }`}
            >
              {isFrozen ? (
                <>
                  <Play className="w-3 h-3" />
                  <span>Resume Live ({frozenSnapshot.length})</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" />
                  <span>Freeze List</span>
                </>
              )}
            </button>

            <div className="relative">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search part, SAP code, color..."
                className="h-7 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] w-56 font-mono rounded-[4px]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-100 text-[11px] font-mono">
          <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-[4px]">
            {(["ALL", "FRONT", "BACK"] as const).map((cam) => (
              <button
                key={cam}
                type="button"
                onClick={() => setCameraFilter(cam)}
                className={`h-6 px-2 text-[10px] font-semibold uppercase rounded-[3px] cursor-pointer ${
                  cameraFilter === cam
                    ? "bg-[#ff5e14] text-white"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {cam}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-[4px]">
            {(["ALL", "UNFLAGGED", "FLAGGED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-6 px-2 text-[10px] font-semibold uppercase rounded-[3px] cursor-pointer ${
                  statusFilter === st
                    ? "bg-neutral-900 text-white"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-neutral-500 text-[10px]">TIME:</span>
            <input
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="h-6.5 px-2 text-[11px] bg-neutral-50 border border-neutral-300 rounded-[4px]"
            />
            <span className="text-neutral-400">–</span>
            <input
              type="time"
              value={timeTo}
              onChange={(e) => setTimeTo(e.target.value)}
              className="h-6.5 px-2 text-[11px] bg-neutral-50 border border-neutral-300 rounded-[4px]"
            />
            {(timeFrom || timeTo || cameraFilter !== "ALL" || statusFilter !== "ALL" || search) ? (
              <button
                type="button"
                onClick={() => {
                  setTimeFrom("");
                  setTimeTo("");
                  setCameraFilter("ALL");
                  setStatusFilter("ALL");
                  setSearch("");
                }}
                className="h-6.5 px-2 text-[10px] text-neutral-600 hover:text-neutral-950 border border-neutral-200 rounded-[4px] cursor-pointer"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="bg-white border border-neutral-200/90 rounded-[6px] overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-100 border-b border-neutral-200 text-[10px] font-mono uppercase text-neutral-600">
            <tr>
              <th className="py-2 px-3">Time</th>
              <th className="py-2 px-3">Part Type</th>
              <th className="py-2 px-3">Camera</th>
              <th className="py-2 px-3">SAP Code</th>
              <th className="py-2 px-3">Color</th>
              <th className="py-2 px-3">Confidence</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 font-mono text-[11px]">
            {filtered.map((item) => {
              const rawCam = item.camera ? String(item.camera).toUpperCase() : "";
              const camLabel = rawCam.includes("2") || rawCam.includes("BACK") ? "BACK" : "FRONT";
              const flag = flags[item.id];
              const isEditingThis = activeId === item.id;
              const conf =
                typeof item.confidence === "number"
                  ? `${(item.confidence * 100).toFixed(1)}%`
                  : item.confidence;

              return (
                <React.Fragment key={item.id}>
                  <tr className="hover:bg-neutral-50/80">
                    <td className="py-2.5 px-3 text-neutral-600 tabular-nums">
                      {item.timestamp}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-neutral-900">
                      {item.partName}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-700">{camLabel}</td>
                    <td className="py-2.5 px-3 text-neutral-900">{item.sapMaterialCode}</td>
                    <td className="py-2.5 px-3 text-neutral-600">
                      {item.color || "PURE_WHITE"}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-neutral-900 tabular-nums">
                      {conf}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {flag ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-[3px] border ${
                              flag.kind === "class_mismatch"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-red-50 text-red-700 border-red-200"
                            }`}
                          >
                            {flag.kind === "class_mismatch"
                              ? `Mismatch → ${flag.actualClass}`
                              : "Invalid"}
                          </span>
                          {flag.flaggedBy ? (
                            <span className="text-[10px] text-neutral-500">
                              by {flag.flaggedBy}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleClearFlag(item.id)}
                            className="p-1 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                            title="Clear flag"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openFlagPrompt(item, "class_mismatch")}
                            className="h-6.5 px-2.5 text-[10px] font-semibold bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 rounded-[4px] shadow-2xs cursor-pointer"
                          >
                            Flag Mismatch
                          </button>
                          <button
                            type="button"
                            onClick={() => openFlagPrompt(item, "invalid")}
                            className="h-6.5 px-2.5 text-[10px] font-semibold bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 rounded-[4px] shadow-2xs cursor-pointer"
                          >
                            Mark Invalid
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>

                  {isEditingThis ? (
                    <tr className="bg-orange-50/40">
                      <td colSpan={7} className="px-3 py-2.5">
                        <form
                          onSubmit={handleSaveFlag}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="text-[11px] font-bold text-neutral-900">
                            {modalKind === "class_mismatch"
                              ? "Actual Class:"
                              : "Reason:"}
                          </span>
                          {modalKind === "class_mismatch" ? (
                            <select
                              value={actualClass}
                              onChange={(e) => setActualClass(e.target.value)}
                              required
                              className="h-7 px-2 text-xs font-mono bg-white border border-neutral-300 rounded-[4px]"
                            >
                              <option value="">Select actual class...</option>
                              {ALL_PART_CLASSES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          ) : null}
                          <input
                            type="text"
                            value={issueNote}
                            onChange={(e) => setIssueNote(e.target.value)}
                            placeholder="Optional note..."
                            className="flex-1 min-w-[180px] h-7 px-2.5 text-xs bg-white border border-neutral-300 rounded-[4px]"
                          />
                          <button
                            type="submit"
                            className="h-7 px-3 text-[11px] font-bold bg-[#ff5e14] hover:bg-[#e55310] text-white rounded-[4px] cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveId(null)}
                            className="h-7 px-2.5 text-[11px] text-neutral-600 hover:text-neutral-900 border border-neutral-300 bg-white rounded-[4px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </form>
                      </td>
                    </tr>
                  ) : null}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>

        {filtered.length === 0 ? (
          <div className="text-center py-8 text-neutral-400 text-xs font-mono">
            No detection logs match the selected filters.
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs font-mono text-neutral-600">
        <span>
          Page {dbPage} of {Math.max(1, Math.ceil(Math.max(dbTotal, defects.length) / 50))} ({Math.max(dbTotal, defects.length)} total records)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={dbPage <= 1 || loadingPage}
            onClick={() => loadDbPage(dbPage - 1)}
            className="h-7 px-2.5 border border-neutral-300 bg-white rounded-[4px] disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={dbPage >= Math.max(1, Math.ceil(Math.max(dbTotal, defects.length) / 50)) || loadingPage}
            onClick={() => loadDbPage(dbPage + 1)}
            className="h-7 px-2.5 border border-neutral-300 bg-white rounded-[4px] disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
