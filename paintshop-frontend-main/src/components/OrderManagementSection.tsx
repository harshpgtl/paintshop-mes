"use client";

import React, { useState } from "react";
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Flame,
  AlertTriangle,
} from "lucide-react";
import { motion } from "framer-motion";
import { ProductionOrder } from "@/types";

interface OrderManagementProps {
  orders: ProductionOrder[];
  onPlaceOrderClick: () => void;
}

export default function OrderManagementSection({
  orders,
  onPlaceOrderClick,
}: OrderManagementProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const filtered = orders.filter((o) => {
    const matchesStatus =
      statusFilter === "ALL" || o.status.toLowerCase() === statusFilter.toLowerCase();
    const matchesSearch =
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.sapOrderCode.toLowerCase().includes(search.toLowerCase()) ||
      o.loggedByName.toLowerCase().includes(search.toLowerCase()) ||
      o.partLabel.toLowerCase().includes(search.toLowerCase()) ||
      o.paintCode.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const getStatusBadge = (status: ProductionOrder["status"]) => {
    switch (status) {
      case "In Spray Booth":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.2 text-[10px] font-bold uppercase bg-orange-50 text-[#ff5e14] border border-orange-200">
            <span className="w-1.5 h-1.5 bg-[#ff5e14] animate-pulse" />
            In Spray Booth
          </span>
        );
      case "Bake Oven":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.2 text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
            <Flame className="w-3 h-3 text-amber-600" />
            Bake Oven
          </span>
        );
      case "Inspection Passed":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.2 text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Passed
          </span>
        );
      case "Queued":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.2 text-[10px] font-bold uppercase bg-neutral-100 text-neutral-600 border border-neutral-200">
            <Clock className="w-3 h-3 text-neutral-500" />
            Queued
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.2 text-[10px] font-bold uppercase bg-red-50 text-red-700 border border-red-200">
            <AlertTriangle className="w-3 h-3 text-red-500" />
            Rework
          </span>
        );
    }
  };

  return (
    <div className="bg-white border border-neutral-200/90 p-4 sm:p-5 shadow-xs">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-neutral-100">
        <div>
          <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wide">
            Order Management
          </h2>
          <p className="text-[11px] text-neutral-500">
            Active production batches and orders
          </p>
        </div>

        {/* Controls: Search & Place Order (Thin heights) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SAP code, order, lead..."
              className="h-7 pl-7 pr-2 text-xs bg-neutral-50 border border-neutral-300 focus:outline-none focus:border-[#ff5e14] w-48 sm:w-56 font-mono"
            />
          </div>

          <button
            onClick={onPlaceOrderClick}
            className="h-7 flex items-center gap-1 px-3 bg-[#ff5e14] hover:bg-[#e84e05] text-white text-xs font-bold uppercase tracking-wider shadow-2xs active:scale-98 transition-all cursor-pointer"
          >
            <span>Place Order</span>
            <Plus className="w-3 h-3 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-200 text-neutral-500 font-semibold uppercase text-[10px] tracking-wider">
              <th className="py-2.5 px-3">Order / SAP Code</th>
              <th className="py-2.5 px-3">Logged By (Transparency)</th>
              <th className="py-2.5 px-3">Component & Formulation</th>
              <th className="py-2.5 px-3">Progress / QTY</th>
              <th className="py-2.5 px-3">Due Date</th>
              <th className="py-2.5 px-3">Priority</th>
              <th className="py-2.5 px-3">Status</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-neutral-100 font-mono">
            {filtered.map((order, idx) => {
              const progressPct = Math.round((order.completedQuantity / order.quantity) * 100);

              return (
                <motion.tr
                  key={order.id}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.15, delay: idx * 0.02 }}
                  className="hover:bg-neutral-50 transition-colors font-sans"
                >
                  {/* Order & SAP */}
                  <td className="py-3 px-3">
                    <div className="font-bold text-neutral-900 font-mono">{order.id}</div>
                    <div className="font-mono text-[10px] text-neutral-400">
                      {order.sapOrderCode}
                    </div>
                  </td>

                  {/* Logged By (Heads / Supervisors) */}
                  <td className="py-3 px-3">
                    <div className="font-bold text-neutral-800 text-xs">
                      {order.loggedByName}
                    </div>
                    <span
                      className={`inline-block text-[9px] px-1.5 py-0.2 font-bold uppercase mt-0.5 border ${
                        order.loggedByRole.includes("Head")
                          ? "bg-purple-50 text-purple-700 border-purple-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      {order.loggedByRole}
                    </span>
                  </td>

                  {/* Component & Paint */}
                  <td className="py-3 px-3">
                    <div className="font-semibold text-neutral-800">{order.partLabel}</div>
                    <div className="text-[11px] text-neutral-500">{order.paintCode}</div>
                  </td>

                  {/* Progress & Quantity */}
                  <td className="py-3 px-3">
                    <div className="flex items-center justify-between text-[10px] font-mono font-semibold text-neutral-700 mb-1">
                      <span>{order.completedQuantity} / {order.quantity} units</span>
                      <span className="text-neutral-400">{progressPct}%</span>
                    </div>
                    <div className="w-28 h-1 bg-neutral-200 overflow-hidden">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className={`h-full ${
                          progressPct === 100 ? "bg-emerald-500" : "bg-[#ff5e14]"
                        }`}
                      />
                    </div>
                  </td>

                  {/* Due Date */}
                  <td className="py-3 px-3 font-mono text-neutral-600 text-xs">
                    {order.dueDate}
                  </td>

                  {/* Priority */}
                  <td className="py-3 px-3">
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.2 border ${
                        order.priority === "Urgent"
                          ? "bg-red-50 text-red-600 border-red-200"
                          : order.priority === "High"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-neutral-100 text-neutral-600 border-neutral-200"
                      }`}
                    >
                      {order.priority}
                    </span>
                  </td>

                  {/* Status */}
                  <td className="py-3 px-3">
                    {getStatusBadge(order.status)}
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="text-center py-8 text-neutral-400 text-xs font-mono">
            No production orders matching filter.
          </div>
        )}
      </div>
    </div>
  );
}
