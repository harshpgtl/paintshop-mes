"use client";

import React, { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Download,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import * as XLSX from "xlsx";
import { DefectEvent, SystemAlert } from "@/types";

interface GeneratedReport {
  id: string;
  filename: string;
  createdAt: string;
  displayTime: string;
  rowCount: number;
  createdBy: string;
  status: "generating" | "ready";
  rows: Record<string, string | number>[];
}

interface AlertsSectionProps {
  alerts: SystemAlert[];
  onAcknowledge: (id: string) => void;
  logs?: DefectEvent[];
  currentUser?: string;
}

const REPORTS_STORAGE_KEY = "paintshop_mes_reports_v1";

function buildReportRows(logs: DefectEvent[]): Record<string, string | number>[] {
  return logs.map((d) => ({
    "Log ID": d.id,
    Time: d.timestamp,
    Camera:
      d.camera?.toUpperCase().includes("2") || d.camera?.toUpperCase().includes("BACK")
        ? "BACK"
        : "FRONT",
    "Part Type": d.partName,
    Color: d.color || "PURE_WHITE",
    "SAP Code": d.sapMaterialCode,
    "Confidence (%)": Number((d.confidence * 100).toFixed(1)),
    Status: d.status,
  }));
}

function downloadWorkbook(report: GeneratedReport): void {
  if (typeof window !== "undefined") {
    window.location.href = "/api/reports/export";
    return;
  }
  const ws = XLSX.utils.json_to_sheet(
    report.rows.length > 0
      ? report.rows
      : [{ Info: "No detections recorded in this shift yet." }]
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PaintShop Report");
  XLSX.writeFile(wb, report.filename);
}

/**
 * Reports section for generating, listing, downloading, and emailing shift XLSX reports via Outlook.
 */
export default function AlertsSection({
  logs = [],
  currentUser = "",
}: AlertsSectionProps): React.ReactElement {
  const [reports, setReports] = useState<GeneratedReport[]>([]);
  const [search, setSearch] = useState<string>("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setReports(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const persistReports = (next: GeneratedReport[]): void => {
    setReports(next);
    try {
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const handleGenerateReport = (): void => {
    const now = new Date();
    const pad = (n: number): string => String(n).padStart(2, "0");
    const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const displayTime = `${datePart} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const filename = `paintshop_report_${datePart}_${timePart}.xlsx`;

    const reportId = `rep-${now.getTime()}`;
    const report: GeneratedReport = {
      id: reportId,
      filename,
      createdAt: now.toISOString(),
      displayTime,
      rowCount: logs.length,
      createdBy: currentUser || "Operator",
      status: "generating",
      rows: buildReportRows(logs),
    };

    const nextWithPending = [report, ...reports];
    persistReports(nextWithPending);

    window.setTimeout(() => {
      setReports((prev) => {
        const completed = prev.map((r) =>
          r.id === reportId ? { ...r, status: "ready" as const } : r
        );
        try {
          localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(completed));
        } catch {
          // Ignore storage write errors
        }
        return completed;
      });
    }, 1400);
  };

  const handleDeleteReport = (id: string): void => {
    persistReports(reports.filter((r) => r.id !== id));
  };

  const filtered = reports.filter(
    (r) =>
      r.filename.toLowerCase().includes(search.toLowerCase()) ||
      r.displayTime.toLowerCase().includes(search.toLowerCase()) ||
      r.createdBy.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="bg-white border border-neutral-200/90 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 rounded-[6px]">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-4 h-4 text-neutral-700 shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-tight font-sans">
              Reports
            </h2>
            <p className="text-[11px] text-neutral-500 font-normal">
              Generate, download, and email shift XLSX reports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search generated reports..."
              className="h-7 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] w-48 sm:w-56 font-mono rounded-[4px]"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            className="h-7 px-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-[#ff5e14] hover:bg-[#e55310] text-white transition-colors cursor-pointer rounded-[4px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-neutral-200/90 p-4 shadow-xs rounded-[6px]">
        {filtered.length === 0 ? (
          <div className="text-center py-10 text-neutral-500 text-xs font-mono">
            No generated reports yet. Click &quot;Generate Report&quot; to create one.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filtered.map((report) => {
              const isReady = report.status !== "generating";
              return (
                <div
                  key={report.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileSpreadsheet
                      className={`w-4 h-4 shrink-0 transition-colors duration-300 ${
                        isReady
                          ? "text-emerald-600"
                          : "text-neutral-400 animate-pulse"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold text-neutral-900 truncate">
                        {report.filename}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                        {isReady ? `${report.displayTime} · ${report.rowCount} detections · ${report.createdBy}` : "Generating report..."}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!isReady}
                      onClick={() => downloadWorkbook(report)}
                      className={`h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold border rounded-[4px] ${
                        isReady
                          ? "bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border-neutral-300 cursor-pointer"
                          : "bg-neutral-50 text-neutral-400 border-neutral-200 cursor-not-allowed"
                      }`}
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReport(report.id)}
                      className="h-7 w-7 inline-flex items-center justify-center text-red-600 hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-[4px] cursor-pointer"
                      title="Delete report"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
