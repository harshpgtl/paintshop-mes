"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Search, Database, Copy, Check, Filter, Plus, X, AlertCircle, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";

export interface SapCatalogItem {
  part_type: string;
  size_spec: string;
  color: string;
  colorHex: string;
  stud_size: string;
  material_description: string;
  sap_code: string;
  is_active: string;
  [key: string]: unknown;
}


const COLOR_SWATCHES: Record<string, string> = {
  PURE_WHITE: "#FFFFFF",
  COOL_GREY: "#94A3B8",
  TRAFFIC_BLACK: "#1E293B",
  POLAR_GREY: "#CBD5E1",
};

const STORAGE_KEY = "paintshop_sap_catalog_v2";

interface SapMappingSectionProps {
  canEdit?: boolean;
}

export default function SapMappingSection({ canEdit = true }: SapMappingSectionProps) {
  const [columns, setColumns] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<SapCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sizeFilter, setSizeFilter] = useState<string>("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Mapping form state
  const [newPartType, setNewPartType] = useState("");
  const [newSizeClass, setNewSizeClass] = useState('20"');
  const [newColor, setNewColor] = useState("PURE_WHITE");
  const [newSapCode, setNewSapCode] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStatus, setNewStatus] = useState<"Active" | "Pending Review">("Active");
  const [formError, setFormError] = useState<string | null>(null);

  const fetchSapMap = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    setDbError(null);
    try {
      if (!forceRefresh && typeof window !== "undefined") {
        const cached = sessionStorage.getItem("paintshop_sap_db_cache_v1");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Array.isArray(parsed.columns) && Array.isArray(parsed.items)) {
            setColumns(parsed.columns);
            setCatalog(parsed.items);
            setIsLoading(false);
            return;
          }
        }
      }
      const res = await fetch("/api/sap-map");
      if (!res.ok) {
        throw new Error("Database connection failed");
      }
      const data = await res.json();
      if (!Array.isArray(data?.columns) || !Array.isArray(data?.items)) {
        throw new Error("Database connection failed");
      }
      setColumns(data.columns);
      setCatalog(data.items);
      if (typeof window !== "undefined") {
        sessionStorage.setItem(
          "paintshop_sap_db_cache_v1",
          JSON.stringify({ columns: data.columns, items: data.items })
        );
      }
    } catch {
      setColumns([]);
      setCatalog([]);
      setDbError("Database connection failed");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSapMap();
  }, [fetchSapMap]);

  const persistCatalog = (next: SapCatalogItem[]) => {
    setCatalog(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const handleAddMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    const part = newPartType.trim();
    const sap = newSapCode.trim().toUpperCase();
    if (!part || !sap) {
      setFormError("Part Type and SAP Code are required.");
      return;
    }

    const colorKey = newColor.trim().toUpperCase() || "PURE_WHITE";
    const description = newDescription.trim() || `${part} (${newSizeClass}) ${colorKey}`;
    try {
      const res = await fetch("/api/sap-map", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          partType: part,
          sizeSpec: newSizeClass,
          color: colorKey,
          studSize: "Standard Spec",
          description,
          sapCode: sap,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || "Failed to save SAP mapping.");
        return;
      }
    } catch {
      setFormError("Network error while saving SAP mapping.");
      return;
    }

    const entry: SapCatalogItem = {
      part_type: part,
      size_spec: newSizeClass,
      color: colorKey,
      colorHex: COLOR_SWATCHES[colorKey] || "#E2E8F0",
      sap_code: sap,
      material_description: description,
      stud_size: "Standard Spec",
      is_active: newStatus,
    };

    persistCatalog([entry, ...catalog]);
    setNewPartType("");
    setNewSapCode("");
    setNewDescription("");
    setFormError(null);
    setShowAddForm(false);
  };

  const handleCopy = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  const filteredCatalog = catalog.filter((item) => {
    const matchesSize =
      sizeFilter === "ALL" ||
      String(item.size_spec || "").toUpperCase() === sizeFilter.toUpperCase();
    const query = search.toLowerCase();
    const matchesSearch =
      String(item.sap_code || "").toLowerCase().includes(query) ||
      String(item.part_type || "").toLowerCase().includes(query) ||
      String(item.material_description || "").toLowerCase().includes(query) ||
      String(item.color || "").toLowerCase().includes(query);
    return matchesSize ? matchesSearch : false;
  });

  return (
    <div className="bg-white border border-neutral-300 p-3.5 sm:p-4 shadow-xs rounded-[6px]">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 bg-neutral-900 flex items-center justify-center text-white shrink-0 rounded-[4px]">
            <Database className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-neutral-900 uppercase tracking-tight font-mono">
              SAP Material SKU Map
            </h3>
            <p className="text-[11px] text-neutral-500 font-sans font-normal">
              Mapping for detection to sap code
            </p>
          </div>
        </div>

        {canEdit ? (
          <button
            onClick={() => {
              setShowAddForm(!showAddForm);
              setFormError(null);
            }}
            className="h-7 px-2.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-[#ff5e14] hover:bg-[#e55310] text-white transition-colors cursor-pointer rounded-[4px]"
          >
            {showAddForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{showAddForm ? "Cancel" : "Add Mapping"}</span>
          </button>
        ) : (
          <span className="h-7 px-2.5 inline-flex items-center text-[10px] font-mono font-semibold uppercase tracking-wider bg-neutral-100 text-neutral-600 border border-neutral-200 rounded-[4px]">
            Read-only access
          </span>
        )}
      </div>

      {/* Inline Add New Mapping Form */}
      {canEdit && showAddForm ? (
        <form
          onSubmit={handleAddMapping}
          className="mb-4 p-3 bg-neutral-50 border border-neutral-200 rounded-[4px] space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <div>
              <label className="text-[9px] font-mono font-semibold text-neutral-500 uppercase block mb-1">
                Part Type *
              </label>
              <input
                type="text"
                value={newPartType}
                onChange={(e) => setNewPartType(e.target.value)}
                placeholder="e.g. front_18_polar"
                className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[3px]"
              />
            </div>

            <div>
              <label className="text-[9px] font-mono font-semibold text-neutral-500 uppercase block mb-1">
                Size Spec
              </label>
              <select
                value={newSizeClass}
                onChange={(e) => setNewSizeClass(e.target.value)}
                className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[3px]"
              >
                <option value='20"'>20&quot;</option>
                <option value='18"'>18&quot;</option>
                <option value="WINDOW">WINDOW</option>
                <option value="UNIVERSAL">UNIVERSAL</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] font-mono font-semibold text-neutral-500 uppercase block mb-1">
                Color
              </label>
              <select
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[3px]"
              >
                <option value="PURE_WHITE">PURE_WHITE</option>
                <option value="COOL_GREY">COOL_GREY</option>
                <option value="TRAFFIC_BLACK">TRAFFIC_BLACK</option>
                <option value="POLAR_GREY">POLAR_GREY</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] font-mono font-semibold text-neutral-500 uppercase block mb-1">
                SAP Code *
              </label>
              <input
                type="text"
                value={newSapCode}
                onChange={(e) => setNewSapCode(e.target.value)}
                placeholder="SAP-41008900"
                className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[3px]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-1">
              <label className="text-[9px] font-mono font-semibold text-neutral-500 uppercase block mb-1">
                Status
              </label>
              <select
                value={newStatus}
                onChange={(e) =>
                  setNewStatus(e.target.value as "Active" | "Pending Review")
                }
                className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[3px]"
              >
                <option value="Active">Active</option>
                <option value="Pending Review">Pending Review</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-1 flex items-end">
              <button
                type="submit"
                className="w-full h-7 px-3 text-[10px] font-bold uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white rounded-[3px] cursor-pointer"
              >
                Save SKU
              </button>
            </div>
          </div>

          <div>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Material description (optional)"
              className="w-full h-7 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-sans rounded-[3px]"
            />
          </div>

          {formError ? (
            <p className="text-[11px] font-mono text-red-600">{formError}</p>
          ) : null}
        </form>
      ) : null}

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
        <div className="relative flex-1 min-w-[200px] max-w-[340px]">
          <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SAP code, part, color..."
            className="w-full h-6.5 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono transition-all rounded-[4px]"
          />
        </div>

        {/* Size Filters */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-neutral-500 font-mono uppercase mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Model:
          </span>
          <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-[4px]">
            {["ALL", '20"', '18"', "WINDOW"].map((size) => (
              <button
                key={size}
                onClick={() => setSizeFilter(size)}
                className={`h-5 px-2 text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer rounded-[3px] ${
                  sizeFilter === size
                    ? "bg-[#ff5e14] text-white shadow-2xs"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalog Table */}
      <div className="overflow-x-auto border border-neutral-200 rounded-[4px]">
        {columns.length > 0 ? (
          <table className="w-full text-left text-xs select-text">
            <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-600 uppercase font-mono text-[9px] font-semibold tracking-wider">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col}
                    className={`py-2 px-3 ${col === "is_active" ? "text-right" : ""}`}
                  >
                    {col.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 font-sans">
              {filteredCatalog.map((item, idx) => (
                <motion.tr
                  key={`${item.sap_code}-${item.part_type}-${idx}`}
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.1, delay: idx * 0.015 }}
                  className="hover:bg-neutral-50/80 transition-colors"
                >
                  {columns.map((col) => {
                    const val = String(item[col] ?? "—");
                    if (col === "part_type") {
                      return (
                        <td key={col} className="py-2.5 px-3 font-mono font-semibold text-neutral-900 text-xs">
                          {val}
                        </td>
                      );
                    }
                    if (col === "size_spec") {
                      return (
                        <td key={col} className="py-2.5 px-3 font-mono text-neutral-600 text-xs">
                          <span className="px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 font-medium rounded-[3px]">
                            {val}
                          </span>
                        </td>
                      );
                    }
                    if (col === "color") {
                      return (
                        <td key={col} className="py-2.5 px-3 font-mono text-xs text-neutral-800 font-normal">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 inline-block shrink-0"
                              style={{ backgroundColor: item.colorHex }}
                            />
                            <span>{val}</span>
                          </div>
                        </td>
                      );
                    }
                    if (col === "sap_code") {
                      return (
                        <td key={col} className="py-2.5 px-3 font-mono">
                          <button
                            onClick={() => handleCopy(val)}
                            title="Click to copy SAP Code"
                            className="flex items-center gap-1.5 px-2 py-0.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-300 font-bold text-xs tracking-tight transition-colors cursor-pointer group rounded-[3px]"
                          >
                            <span>{val}</span>
                            {copiedCode === val ? (
                              <Check className="w-3 h-3 text-[#ff5e14]" />
                            ) : (
                              <Copy className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100" />
                            )}
                          </button>
                        </td>
                      );
                    }
                    if (col === "is_active") {
                      return (
                        <td key={col} className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-neutral-100 text-neutral-800 border border-neutral-200 font-mono rounded-[3px]">
                            <span className="w-1.5 h-1.5 bg-[#ff5e14] rounded-full" />
                            {val}
                          </span>
                        </td>
                      );
                    }
                    return (
                      <td key={col} className="py-2.5 px-3 text-neutral-700 text-xs font-mono">
                        {val}
                      </td>
                    );
                  })}
                </motion.tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {dbError ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-red-600 text-xs font-mono font-semibold">
              <AlertCircle className="w-4 h-4" />
              <span>{dbError}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchSapMap(true)}
              className="h-7 px-3 inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold bg-neutral-900 hover:bg-neutral-800 text-white rounded-[4px] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        ) : isLoading ? (
          <div className="text-center py-6 text-neutral-400 text-xs font-mono">
            Loading SAP mappings from database...
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="text-center py-6 text-neutral-400 text-xs font-mono">
            No SAP mappings match your search query.
          </div>
        ) : null}
      </div>
    </div>
  );
}
